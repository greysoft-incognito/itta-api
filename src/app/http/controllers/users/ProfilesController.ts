import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'

type Role = 'client' | 'creator'
type Profile = ClientProfile | CreatorProfile

/**
 * ProfilesController
 *
 * A User (the auth identity) may own a client and/or a creator profile; the
 * active `role` decides which one is the runtime owner. Lists the user's
 * profiles, creates the other-role profile ("link an account"), and switches the
 * active role. Switching mutates `role`, which `requireRole` and profile
 * resolution already read — so it takes effect on the next request.
 */
export default class ProfilesController extends BaseController {
    /** GET /me/profiles — the user's profiles and which one is active. */
    async index () {
        const user = await this.user().load(['clientProfile', 'creatorProfile'])
        const [client, creator] = [user.getAttribute('clientProfile'), user.getAttribute('creatorProfile')]

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                activeRole: user.role,
                profiles: [
                    ...(client ? [this.view(client, 'client', user)] : []),
                    ...(creator ? [this.view(creator, 'creator', user)] : []),
                ],
            },
        }
    }

    /** POST /me/profiles — create the other-role profile for this user. */
    async create () {
        const user = this.user()
        const data = await this.validate({
            role: ['required', 'in:client,creator'],
            location: ['nullable', 'string'],
            specialisms: ['nullable', 'array'],
            bio: ['nullable', 'string'],
            startingPrice: ['nullable', 'integer'],
        })
        const role = data.role as Role

        const builder = role === 'creator' ? user.creatorProfile() : user.clientProfile()
        if (await builder.first()) throw new RequestException(`You already have a ${role} profile`, 409)

        const profile = user[role === 'creator' ? 'creatorProfile' : 'clientProfile']().with('user').make() as Profile
        profile.fill({
            location: (data.location as string) ?? null,
            ...(role === 'creator'
                ? { specialisms: data.specialisms ?? null, bio: (data.bio as string) ?? null, startingPrice: (data.startingPrice as number) ?? null }
                : {}),
        } as never)
        await profile.save()

        return { status: 'success', message: `${role} profile created`, code: 201, data: this.view(profile, role, user) }
    }

    /** POST /me/profiles/switch — make an owned profile the active one. */
    async switch () {
        const user = this.user()
        const data = await this.validate({ role: ['required', 'in:client,creator'] })
        const role = data.role as Role

        const builder = role === 'creator' ? user.creatorProfile() : user.clientProfile()
        if (!(await builder.first())) throw new RequestException(`You do not have a ${role} profile`, 422)

        await user.fill({ role }).save()

        return { status: 'success', message: `Switched to ${role}`, code: 200, data: { activeRole: role } }
    }

    private view (profile: Profile, role: Role, user: User) {
        const base = {
            role,
            id: profile.id,
            name: `${user.firstName} ${user.lastName}`.trim(),
            location: profile.getAttribute('location') ?? null,
            onboardingCompleted: !!profile.getAttribute('onboardingCompletedAt'),
        }
        if (role === 'creator') {
            return {
                ...base,
                specialisms: profile.getAttribute('specialisms') ?? [],
                bio: profile.getAttribute('bio') ?? null,
                startingPrice: profile.getAttribute('startingPrice') ?? null,
                rating: Number(profile.getAttribute('rating') ?? 0),
                verified: !!profile.getAttribute('verified'),
            }
        }

        return base
    }

    private user (): User {
        return this.ctx.req.user!
    }
}
