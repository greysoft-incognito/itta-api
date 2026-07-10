import AccountProfileCollection from '../../resources/AccountProfileCollection'
import AccountProfileResource from '../../resources/AccountProfileResource'
import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { SellerProfile } from '@app/models/SellerProfile'
import { RequestException } from '@arkstack/common'
import { SELF_SERVE_ROLES } from '@app/support/roles'
import type { SelfServeRole } from '@app/support/roles'
import { User } from '@app/models/User'
import { MANAGED_PROFILE_TYPES, activeGrantsForManager } from '@app/support/profile-managers'
import { carriedIdentity, personVerifiedIdentity } from '@app/support/kyc'

type Role = SelfServeRole
type Profile = ClientProfile | TailorProfile | SellerProfile

/** `in:` rule listing the roles a person can self-link/switch (Phase 13D/14). */
const SELF_SERVE_IN = `in:${SELF_SERVE_ROLES.join(',')}`

/** The `User` hasOne relation method backing each self-serve role. */
const PROFILE_RELATION: Record<Role, 'clientProfile' | 'tailorProfile' | 'sellerProfile'> = {
    client: 'clientProfile',
    tailor: 'tailorProfile',
    seller: 'sellerProfile',
}

/**
 * ProfilesController
 *
 * A User (the auth identity) may own one profile per self-serve role
 * (`SELF_SERVE_ROLES` — client, tailor, seller). Cardinality is one profile per
 * `(user, role)`, enforced by the unique `(user_id)` on each profile table plus the
 * duplicate guard in `create`. The active `role` decides which profile is the
 * runtime owner. Lists the user's profiles, creates the other-role profile ("link
 * an account"), and switches the active role. Switching mutates `role`, which
 * `requireRole` and profile resolution read — so it takes effect on the next request.
 */
export default class ProfilesController extends BaseController {
    /** GET /me/profiles — the user's profiles and which one is active. A curator
     *  may own many tailor profiles, so tailors are listed in full (not hasOne). */
    async index () {
        const user = await this.user().load(['clientProfile', 'sellerProfile'])

        const profiles: Profile[] = []
        const stamp = (profile: Profile | null, role: Role) => {
            if (!profile) return
            profile.setAttribute('user', user)
            profile.setAttribute('role', role)
            profiles.push(profile)
        }

        stamp(user.getAttribute('clientProfile') as Profile | null, 'client')
        stamp(user.getAttribute('sellerProfile') as Profile | null, 'seller')
        const tailors = (await TailorProfile.query().where({ userId: user.id }).orderBy([{ createdAt: 'asc' }]).get()).all()
        for (const tailor of tailors) stamp(tailor as Profile, 'tailor')

        return new AccountProfileCollection(profiles).additional({
            activeRole: user.role,
            activeProfileId: this.activeProfileId(),
            isCurator: Boolean(user.getAttribute('isCurator')),
            // The curator's own delegation code (null for non-curators) — shown so
            // they can hand it to owners who want to delegate a profile to them.
            curationCode: (user.getAttribute('curationCode') as string | null) ?? null,
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * GET /me/managed-profiles — profiles granted to me as a curator (by admin
     * assignment or owner delegation). These are owned by other users; the switcher
     * lists them alongside my own and switches into them via the active-profile
     * header. Each carries its `scope` so the UI can reflect what I may do.
     */
    async managed () {
        const grants = await activeGrantsForManager(this.user().id)
        const data = await Promise.all(grants.map(async (grant) => {
            const meta = MANAGED_PROFILE_TYPES[grant.profileType]
            const profile = meta
                ? await meta.model.query().where({ id: grant.profileId }).with('user').first()
                : null
            const owner = profile?.getAttribute('user') as User | null

            return {
                id: grant.profileId,
                profileType: grant.profileType,
                role: meta?.role ?? null,
                name: (profile?.getAttribute('name') as string | null) ?? owner?.getAttribute('name') ?? null,
                scope: grant.scope ?? [],
                grantedBy: grant.grantedBy,
                owner: owner ? { id: owner.id, name: owner.getAttribute('name') } : null,
            }
        }))

        return { status: 'success', message: 'OK', code: 200, data }
    }

    /** POST /me/profiles — create the other-role profile for this user. */
    async create () {
        const user = this.user()
        const data = await this.validate({
            role: ['required', SELF_SERVE_IN],
            location: ['nullable', 'string'],
            specialisms: ['nullable', 'array'],
            bio: ['nullable', 'string'],
            startingPrice: ['nullable', 'integer'],
            businessName: ['nullable', 'string'],
            categories: ['nullable', 'array'],
        })
        const role = data.role as Role

        // A curator may own many tailor profiles (the only relaxed cardinality);
        // everyone else stays capped at one profile per type.
        const isCurator = Boolean(user.getAttribute('isCurator'))
        const allowsMany = isCurator && role === 'tailor'
        const builder = user[PROFILE_RELATION[role]]()
        if (!allowsMany && await builder.first()) {
            throw new RequestException(`You already have a ${role} profile`, 409)
        }

        if (role === 'seller' && !String(data.businessName ?? '').trim()) {
            throw new RequestException('A business name is required for a seller profile', 422)
        }

        const profile = user[PROFILE_RELATION[role]]().with('user').make() as Profile
        profile.fill({
            location: (data.location as string) ?? null,
            ...(role === 'tailor'
                ? { specialisms: data.specialisms ?? null, bio: (data.bio as string) ?? null, startingPrice: (data.startingPrice as number) ?? null }
                : {}),
            ...(role === 'seller'
                ? { businessName: data.businessName as string, bio: (data.bio as string) ?? null, categories: data.categories ?? null }
                : {}),
        } as never)
        await profile.save()

        // §8.w: identity is person-level. If the human already verified their
        // legal identity on another profile, carry it onto the new one so linking
        // a second role never asks them to re-verify the same NIN/selfie.
        const identity = await personVerifiedIdentity(user)
        if (identity) {
            await (profile as Profile).kyc().make().fill(carriedIdentity(identity) as never).save()
        }

        profile.setAttribute('user', user)
        profile.setAttribute('role', role)

        return new AccountProfileResource(profile).additional({
            status: 'success',
            message: `${role} profile created`,
            code: 201
        }).response().setStatusCode(201)
    }

    /** POST /me/profiles/switch — make an owned profile the active one. */
    async switch () {
        const user = this.user()
        const data = await this.validate({ role: ['required', SELF_SERVE_IN] })
        const role = data.role as Role

        const builder = user[PROFILE_RELATION[role]]()
        if (!(await builder.first())) throw new RequestException(`You do not have a ${role} profile`, 422)

        await user.fill({ role }).save()

        return { status: 'success', message: `Switched to ${role}`, code: 200, data: { activeRole: role } }
    }

    private user (): User {
        return this.ctx.req.user!
    }
}
