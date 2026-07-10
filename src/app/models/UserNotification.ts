import { UserNotification as BaseUserNotification, NotificationData } from '@arkstack/notifications'
import { UserNotificationFactory } from 'src/database/factories/UserNotificationFactory'
import { User } from './User'

export class UserNotification extends BaseUserNotification {
    protected static factoryClass = UserNotificationFactory
    declare userId: string
    declare type: string | null
    declare title: string
    declare description: string
    declare actionText: string | null
    declare actionLink: string | null
    declare meta: NotificationData | null
    declare topic: string | null
    /** Intended profile role (client|tailor|seller); null = account-level (all profiles). */
    declare recipientRole: string | null
    declare readAt: Date | null
    declare dedupeKey: string | null

    protected static columns = {
        userId: 'user_id',
        actionText: 'action_text',
        actionLink: 'action_link',
        recipientRole: 'recipient_role',
        readAt: 'read_at',
        dedupeKey: 'dedupe_key',
    }

    protected override casts = {
        meta: 'json',
    } as const

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}
