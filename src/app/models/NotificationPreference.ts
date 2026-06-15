import { CastMap, Model } from 'arkormx'

import { NotificationPreferences } from 'src/app/support/notifications'

/**
 * NotificationPreference
 *
 * Per-user map of notification category → channel → enabled.
 */
export class NotificationPreference extends Model {
    protected static table = 'notification_preferences'

    declare id: string
    declare userId: string
    declare preferences: NotificationPreferences
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        preferences: 'json',
    }
}
