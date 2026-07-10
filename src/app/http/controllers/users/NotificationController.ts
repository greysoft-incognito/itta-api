import { NotificationPreferences, PREFERENCE_CATEGORIES, PREFERENCE_CHANNELS, defaultPreferences } from 'src/app/support/notifications'

import { BaseController } from '@controllers/BaseController'
import NotificationCollection from 'src/app/http/resources/NotificationCollection'
import { NotificationPreference } from '@app/models/NotificationPreference'
import NotificationResource from 'src/app/http/resources/NotificationResource'
import { UserNotification } from '@app/models/UserNotification'
import { QueryBuilder } from 'arkormx'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * NotificationController
 *
 * A user's own notification inbox. Notifications are produced by domain services
 * only — users may list, read, mark all read, dismiss, and manage preferences,
 * but never create or edit notification content.
 */
export default class NotificationController extends BaseController {
    /** The user's notifications for the active profile, newest first (§8.v). */
    async index () {
        const role = this.scopeRole()
        const query = UserNotification.query()
            .where({ userId: this.userId() })
            .where((sub: QueryBuilder<UserNotification>) => this.scopeToRole(sub, role))
            .when(this.query.topic, q => q.where({ topic: String(this.query.topic) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        const paginator = await query.paginate(perPage(this.query))
        // Account-level rows (null role) surface on every profile; stamp the serving
        // role so the frontend's `recipientRole === activeRole` filter keeps them.
        for (const row of paginator.data.all() as UserNotification[]) {
            if (!row.recipientRole) row.setAttribute('recipientRole', role)
        }

        return new NotificationCollection(paginator).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** Unread count for a nav badge, scoped to the active profile (§8.v). */
    async unreadCount () {
        const count = await UserNotification.query()
            .where({ userId: this.userId(), readAt: null })
            .where((sub: QueryBuilder<UserNotification>) => this.scopeToRole(sub, this.scopeRole()))
            .count()

        return { status: 'success', message: 'OK', code: 200, data: { unread: Number(count) } }
    }

    /** Mark one notification read. */
    async markRead () {
        const notification = await UserNotification.query().findOrFail(String(this.params.notification))
        assertOwner(notification.userId, this.userId())
        if (!notification.readAt) await notification.fill({ readAt: new Date() }).save()

        return new NotificationResource(notification).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Mark the active profile's unread notifications read (§8.v: never the other profile's). */
    async markAllRead () {
        const unread = (await UserNotification.query()
            .where({ userId: this.userId(), readAt: null })
            .where((sub: QueryBuilder<UserNotification>) => this.scopeToRole(sub, this.scopeRole()))
            .get()).all()
        const now = new Date()
        for (const notification of unread) await notification.fill({ readAt: now }).save()

        return { status: 'success', message: 'All notifications marked read', code: 200, data: { updated: unread.length } }
    }

    /** Mark every unread notification of one topic read, in a single round-trip. */
    async markTopicRead () {
        const topic = String(this.params.topic)
        const unread = (await UserNotification.query()
            .where({ userId: this.userId(), topic, readAt: null })
            .where((sub: QueryBuilder<UserNotification>) => this.scopeToRole(sub, this.scopeRole()))
            .get()).all()
        const now = new Date()
        for (const notification of unread) await notification.fill({ readAt: now }).save()

        return { status: 'success', message: 'Topic marked read', code: 200, data: { topic, updated: unread.length } }
    }

    /** Dismiss (delete) one of the user's own notifications. */
    async dismiss () {
        const notification = await UserNotification.query().findOrFail(String(this.params.notification))
        assertOwner(notification.userId, this.userId())
        await notification.delete()

        return this.ctx.res.status(204).send()
    }

    /** The user's notification preferences (defaults when unset). */
    async preferences () {
        const record = await NotificationPreference.query().where({ userId: this.userId() }).first()

        return { status: 'success', message: 'OK', code: 200, data: record?.preferences ?? defaultPreferences() }
    }

    /** Replace the user's notification preferences. */
    async updatePreferences () {
        const data = await this.validate({ preferences: ['required', 'object'] })
        const sanitized = this.sanitize(data.preferences as NotificationPreferences)

        await NotificationPreference.query().updateOrCreate({ userId: this.userId() }, { preferences: sanitized })

        return { status: 'success', message: 'Preferences updated', code: 200, data: sanitized }
    }

    /** Merge supplied booleans over defaults, ignoring unknown categories/channels. */
    private sanitize (input: NotificationPreferences): NotificationPreferences {
        const result = defaultPreferences()
        for (const category of PREFERENCE_CATEGORIES) {
            for (const channel of PREFERENCE_CHANNELS) {
                const value = input?.[category]?.[channel]
                if (typeof value === 'boolean') result[category][channel] = value
            }
        }

        return result
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }

    /**
     * The role to scope the stream to: the frontend's explicit `?role=` when sent,
     * else the active profile role from the `X-Itta-Profile` header (§8.v).
     */
    private scopeRole (): string {
        return this.query.role ? String(this.query.role) : this.activeRole()
    }

    /**
     * Restrict a query to the active profile's rows: its own `recipient_role` plus
     * account-level rows (null role: identity, security) that surface everywhere.
     */
    private scopeToRole (sub: QueryBuilder<UserNotification>, role: string): void {
        sub.whereNull('recipientRole').orWhere('recipientRole', role)
    }
}
