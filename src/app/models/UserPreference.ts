import { CastMap, Model } from 'arkormx'

export type ProfileVisibility = 'public' | 'followers'

/**
 * UserPreference
 *
 * Per-user region (country/currency/language) and privacy settings. One row per
 * user; absent rows fall back to defaults. Notification channel preferences live
 * separately in [[NotificationPreference]].
 */
export class UserPreference extends Model {
    protected static table = 'user_preferences'

    declare id: string
    declare userId: string
    declare country: string
    declare currency: string
    declare language: string
    declare profileVisibility: ProfileVisibility
    declare showMeasurements: boolean
    declare allowMessages: boolean
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        profileVisibility: 'profile_visibility',
        showMeasurements: 'show_measurements',
        allowMessages: 'allow_messages',
    }

    protected override casts: CastMap = {
        showMeasurements: 'boolean',
        allowMessages: 'boolean',
    }
}
