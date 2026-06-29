import AdminListingCollection from 'src/app/http/resources/AdminListingCollection'
import AdminUserCollection from 'src/app/http/resources/AdminUserCollection'
import AdminUserDetailResource from 'src/app/http/resources/AdminUserDetailResource'
import AdminUserResource from 'src/app/http/resources/AdminUserResource'
import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { Dispute } from '@app/models/Dispute'
import { Entitlement } from '@app/models/Entitlement'
import { MarketListing } from '@app/models/MarketListing'
import { PersonalAccessToken } from '@app/models/PersonalAccessToken'
import { RequestException } from '@arkstack/common'
import { SupportTicket } from '@app/models/SupportTicket'
import { User } from '@app/models/User'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

function avatarUrlOf (profile: { getAttribute (k: string): unknown } | null): string | null {
    return ((profile?.getAttribute('avatarMedia') as { url?: string } | null)?.url) ?? null
}

/**
 * Admin/UsersController
 *
 * Operator user management: search the directory, inspect an account, and
 * suspend / reactivate / force-logout. Gated by `users.manage`, host-gated, and
 * audited. Suspending revokes the user's sessions and blocks future logins.
 */
export default class AdminUsersController extends BaseController {
    /** Directory with `?q=` search over name/email and `?status=suspended|active`. */
    async index () {
        const q = this.query.q ? `%${String(this.query.q)}%` : null
        const status = this.query.status ? String(this.query.status) : null

        const paginator = await User.query()
            // Match the full name (first + last) as one string so "Jane Doe" hits, plus email.
            .when(q, query => query.whereRaw(`
                (CONCAT_WS(' ', first_name, last_name) ILIKE ? OR email ILIKE ?)
            `, [q, q]))
            .when(status === 'suspended', query => query.whereRaw('suspended_at IS NOT NULL'))
            .when(status === 'active', query => query.whereRaw('suspended_at IS NULL'))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        await this.hydrateAvatars(paginator.data.all())

        return new AdminUserCollection(paginator).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Attach each user's profile avatar (client or tailor) for the directory. */
    private async hydrateAvatars (users: User[]): Promise<void> {
        const ids = users.map(u => u.id)
        if (!ids.length) return

        const profiles = [
            ...(await ClientProfile.query().whereIn('userId', ids).with('avatarMedia').get()).all(),
            ...(await TailorProfile.query().whereIn('userId', ids).with('avatarMedia').get()).all(),
        ]
        const avatarOf = new Map<string, string>()
        for (const profile of profiles) {
            const url = avatarUrlOf(profile)
            if (url) avatarOf.set(String(profile.getAttribute('userId')), url)
        }

        for (const user of users) user.setAttribute('avatarUrl', avatarOf.get(user.id) ?? null)
    }

    /**
     * A single account with its profiles (a user may hold both a client and a
     * tailor account — multi-account), entitlements, suspension state, and the
     * content they created / are associated with (support tickets, disputes,
     * listings).
     */
    async show () {
        const user = await this.resolveUser()

        // Both profiles — multi-account: a user can be a client and a tailor.
        const client = await ClientProfile.query().where({ userId: user.id }).with('avatarMedia').first()
        const tailor = await TailorProfile.query().where({ userId: user.id }).with('avatarMedia').first()

        const accounts: Array<Record<string, unknown>> = []
        if (client) {
            accounts.push({ type: 'client', id: client.id, avatarUrl: avatarUrlOf(client) })
        }
        if (tailor) {
            accounts.push({
                type: 'tailor',
                id: tailor.id,
                avatarUrl: avatarUrlOf(tailor),
                rating: Number(tailor.getAttribute('rating') ?? 0),
                specialisms: (tailor.getAttribute('specialisms') ?? []) as unknown,
            })
        }

        const primary = user.role === 'tailor' ? (tailor ?? client) : (client ?? tailor)
        const profileIds = accounts.map(a => String(a.id))

        const entitlements = (await Entitlement.query().where({ userId: user.id }).get()).all()
        const tickets = (await SupportTicket.query().where({ userId: user.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).limit(25).get()).all()
        const disputes = profileIds.length
            ? (await Dispute.query().whereIn('openedById', profileIds as never)
                .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).limit(25).get()).all()
            : []

        user.setAttribute('avatarUrl', avatarUrlOf(primary ?? null))
        user.setAttribute('profileId', primary?.id ?? null)
        user.setAttribute('accounts', accounts)
        user.setAttribute('entitlements', entitlements.map(e => ({
            audience: e.getAttribute('audience'),
            status: e.getAttribute('status'),
            expiresAt: e.getAttribute('expiresAt') ?? null,
        })))
        user.setAttribute('supportTickets', tickets.map(t => ({
            id: t.id,
            kind: t.getAttribute('kind'),
            subject: t.getAttribute('subject') ?? null,
            status: t.getAttribute('status'),
            createdAt: t.getAttribute('createdAt'),
        })))
        user.setAttribute('disputes', disputes.map(d => ({
            id: d.id,
            orderId: d.getAttribute('orderId'),
            category: d.getAttribute('category'),
            status: d.getAttribute('status'),
            createdAt: d.getAttribute('createdAt'),
        })))

        return new AdminUserDetailResource(user).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** A user's marketplace listings, paginated (for the infinite-scroll panel on the detail). */
    async listings () {
        const paginator = await MarketListing.query()
            .where({ userId: String(this.params.user) })
            .with(['user'])
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return new AdminListingCollection(paginator).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Suspend an account: record the reason, revoke its sessions, block logins. */
    async suspend () {
        const user = await this.resolveUser()
        const { reason } = await this.validate({ reason: ['nullable', 'string', 'max:500'] })
        if (user.id === this.ctx.req.user!.id) throw new RequestException('You cannot suspend your own account', 422)

        await user.fill({ suspendedAt: new Date(), suspensionReason: reason ?? null }).save()
        const revoked = await this.revokeSessions(user.id)
        await recordAdminAction(this.ctx, {
            action: 'user.suspend', targetType: 'User', targetId: user.id, meta: { reason: reason ?? null, sessionsRevoked: revoked },
        })

        return new AdminUserResource(user).additional({ status: 'success', message: 'Account suspended', code: 200 })
    }

    /** Lift a suspension. */
    async reactivate () {
        const user = await this.resolveUser()
        await user.fill({ suspendedAt: null, suspensionReason: null }).save()
        await recordAdminAction(this.ctx, { action: 'user.reactivate', targetType: 'User', targetId: user.id })

        return new AdminUserResource(user).additional({ status: 'success', message: 'Account reactivated', code: 200 })
    }

    /** Provision a user as a curator (Phase 15B): they may own many tailor
     *  profiles. Ensures a default client profile so they have a base identity. */
    async grantCurator () {
        const user = await this.resolveUser()
        await user.fill({ isCurator: true }).save()

        if (!(await ClientProfile.query().where({ userId: user.id }).first())) {
            await new ClientProfile().fill({ userId: user.id }).save()
        }
        await recordAdminAction(this.ctx, { action: 'user.curator.grant', targetType: 'User', targetId: user.id })

        return new AdminUserResource(user).additional({ status: 'success', message: 'Curator provisioned', code: 200 })
    }

    /** Revoke curator status (their existing tailor profiles are left intact). */
    async revokeCurator () {
        const user = await this.resolveUser()
        await user.fill({ isCurator: false }).save()
        await recordAdminAction(this.ctx, { action: 'user.curator.revoke', targetType: 'User', targetId: user.id })

        return new AdminUserResource(user).additional({ status: 'success', message: 'Curator revoked', code: 200 })
    }

    /** Revoke all of a user's sessions without suspending them. */
    async forceLogout () {
        const user = await this.resolveUser()
        const revoked = await this.revokeSessions(user.id)
        await recordAdminAction(this.ctx, { action: 'user.logout', targetType: 'User', targetId: user.id, meta: { sessionsRevoked: revoked } })

        return { status: 'success', message: 'Sessions revoked', code: 200, data: { userId: user.id, sessionsRevoked: revoked } }
    }

    private async revokeSessions (userId: string): Promise<number> {
        const tokens = await PersonalAccessToken.query().where({ userId }).get()
        const count = tokens.all().length
        await PersonalAccessToken.query().where({ userId }).delete()

        return count
    }

    private resolveUser (): Promise<User> {
        return User.query().findOrFail(String(this.params.user))
    }
}
