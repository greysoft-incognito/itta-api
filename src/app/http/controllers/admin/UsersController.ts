import { BaseController } from '@controllers/BaseController'
import { Entitlement } from '@app/models/Entitlement'
import { PersonalAccessToken } from '@app/models/PersonalAccessToken'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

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
            .when(q, query => query.whereRaw('(first_name ILIKE ? OR last_name ILIKE ? OR email ILIKE ?)', [q, q, q]))
            .when(status === 'suspended', query => query.whereRaw('suspended_at IS NOT NULL'))
            .when(status === 'active', query => query.whereRaw('suspended_at IS NULL'))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        const data = paginator.data.all().map(user => this.summary(user))

        return { status: 'success', message: 'OK', code: 200, data, meta: paginator.meta }
    }

    /** A single account with profile + entitlements + suspension state. */
    async show () {
        const user = await this.resolveUser()
        await user.loadProfile()
        const entitlements = (await Entitlement.query().where({ userId: user.id }).get()).all()
        const profile = user.getAttribute('profile') as { id?: string } | null

        return {
            status: 'success', message: 'OK', code: 200,
            data: {
                ...this.summary(user),
                phone: user.phone ?? null,
                emailVerifiedAt: user.emailVerifiedAt ?? null,
                phoneVerifiedAt: user.phoneVerifiedAt ?? null,
                profileId: profile?.id ?? null,
                entitlements: entitlements.map(e => ({
                    audience: e.getAttribute('audience'),
                    status: e.getAttribute('status'),
                    expiresAt: e.getAttribute('expiresAt') ?? null,
                })),
            },
        }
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

        return { status: 'success', message: 'Account suspended', code: 200, data: this.summary(user) }
    }

    /** Lift a suspension. */
    async reactivate () {
        const user = await this.resolveUser()
        await user.fill({ suspendedAt: null, suspensionReason: null }).save()
        await recordAdminAction(this.ctx, { action: 'user.reactivate', targetType: 'User', targetId: user.id })

        return { status: 'success', message: 'Account reactivated', code: 200, data: this.summary(user) }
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

    private summary (user: User) {
        return {
            id: user.id,
            name: user.getAttribute('name'),
            email: user.email,
            role: user.role,
            suspendedAt: user.suspendedAt ?? null,
            suspensionReason: user.suspensionReason ?? null,
            createdAt: user.createdAt,
        }
    }

    private async resolveUser (): Promise<User> {
        const user = await User.query().find(String(this.params.user))
        if (!user) throw new RequestException('User not found', 404)

        return user
    }
}
