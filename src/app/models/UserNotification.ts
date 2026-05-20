import { UserNotification as BaseUserNotification } from '@arkstack/notifications'
import { User } from './User'

export class UserNotification extends BaseUserNotification {
    declare userId: string
    declare type?: string
    declare title: string
    declare description: string
    declare actionText?: string
    declare actionLink?: string
    declare meta?: Record<string, string> | string
    declare readAt?: Date | string

    protected static columns = {
        userId: 'user_id',
        actionText: 'action_text',
        actionLink: 'action_link',
        readAt: 'read_at',
    }

    protected override casts = {
        meta: 'json',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}
