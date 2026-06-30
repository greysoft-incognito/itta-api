import { BaseController } from '@controllers/BaseController'
import { ProfileManager } from '@app/models/ProfileManager'
import { RequestException } from '@arkstack/common'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import {
    activeGrantsForProfile,
    grantProfileManagement,
    revokeProfileManagement,
    sanitizeScope,
} from '@app/support/profile-managers'

/**
 * ProfileManagerController (owner-facing, Phase 15D)
 *
 * Lets a tailor profile's **owner** delegate management of their own profile to a
 * curator, with a permission `scope`, and revoke it. Scoped to `/me/tailor/...`;
 * the active profile (header) must be one the caller **owns** — a curator cannot
 * re-delegate a profile that was merely delegated to them. Seller parity rides the
 * same `profile_managers` table later.
 */
export default class ProfileManagerController extends BaseController {
    /** GET /me/tailor/managers — curators currently managing my active tailor profile. */
    async index () {
        const profile = await this.ownedTailorProfile()
        const grants = await activeGrantsForProfile('TailorProfile', profile.id)

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: grants.map(grant => this.describe(grant)),
        }
    }

    /** POST /me/tailor/managers — delegate my tailor profile to a curator by their code. */
    async store () {
        const profile = await this.ownedTailorProfile()
        const data = await this.validate({
            curationCode: ['required', 'string'],
            scope: ['nullable', 'array'],
        })

        // The curator is identified by the curation code they shared; a non-null
        // code is what makes a user a curator, so a match is necessarily one.
        const manager = await User.query().where({ curationCode: String(data.curationCode).trim() }).first()
        if (!manager) throw new RequestException('No curator found for that code', 404)
        if (manager.id === this.userId()) {
            throw new RequestException('You already own this profile', 422)
        }

        const scope = sanitizeScope(data.scope)
        const grant = await grantProfileManagement({
            managerUserId: manager.id,
            profileType: 'TailorProfile',
            profileId: profile.id,
            scope,
            grantedBy: 'owner',
            grantedByUserId: this.userId(),
        })

        return {
            status: 'success',
            message: 'Curator delegated',
            code: 201,
            data: this.describe(grant.setAttribute('manager', manager)),
        }
    }

    /** DELETE /me/tailor/managers/:manager — revoke a curator's delegation. */
    async destroy () {
        const profile = await this.ownedTailorProfile()
        const revoked = await revokeProfileManagement(String(this.params.manager), profile.id)
        if (!revoked) throw new RequestException('That curator does not manage this profile', 404)

        return { status: 'success', message: 'Delegation revoked', code: 200 }
    }

    /** The caller's active tailor profile, asserting they **own** it (not merely manage it). */
    private async ownedTailorProfile (): Promise<TailorProfile> {
        const profile = await this.activeTailorProfile()
        if (!profile) throw new RequestException('A tailor profile is required', 422)
        if (profile.userId !== this.userId()) {
            throw new RequestException('Only the profile owner can manage its delegations', 403)
        }

        return profile
    }

    private describe (grant: ProfileManager): Record<string, unknown> {
        const manager = grant.getAttribute('manager') as User | null

        return {
            id: grant.id,
            managerUserId: grant.managerUserId,
            scope: grant.scope ?? [],
            grantedBy: grant.grantedBy,
            manager: manager ? { id: manager.id, name: manager.getAttribute('name'), email: manager.email } : null,
        }
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
