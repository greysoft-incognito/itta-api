import { ProfileVisibility, UserPreference } from '@app/models/UserPreference'

import { BaseController } from '@controllers/BaseController'
import UserPreferenceResource from '../resources/UserPreferenceResource'

const VISIBILITIES: ProfileVisibility[] = ['public', 'followers']

/**
 * PreferenceController
 *
 * Region (country/currency/language) and privacy preferences for the
 * authenticated user. Defaults are returned when no row exists yet; updates are
 * a partial upsert. Notification channel preferences live in NotificationController.
 */
export default class PreferenceController extends BaseController {
    /** GET /me/preferences — current preferences, or defaults when unset. */
    async show () {
        const record = await UserPreference.query().where({ userId: this.userId() }).first()

        return new UserPreferenceResource(record ?? {})
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** PUT /me/preferences — partial upsert of region and/or privacy fields. */
    async update () {
        const data = await this.validate({
            country: ['nullable', 'string'],
            currency: ['nullable', 'string'],
            language: ['nullable', 'string'],
            visibility: ['nullable', 'string'],
            showMeasurements: ['nullable', 'boolean'],
            allowMessages: ['nullable', 'boolean'],
        })

        const record = await UserPreference.query().where({ userId: this.userId() }).first()
            ?? new UserPreference().fill({ userId: this.userId() })

        const patch: Record<string, unknown> = {}
        if (data.country != null) patch.country = String(data.country)
        if (data.currency != null) patch.currency = String(data.currency)
        if (data.language != null) patch.language = String(data.language)
        if (VISIBILITIES.includes(data.visibility as ProfileVisibility)) patch.profileVisibility = data.visibility
        if (typeof data.showMeasurements === 'boolean') patch.showMeasurements = data.showMeasurements
        if (typeof data.allowMessages === 'boolean') patch.allowMessages = data.allowMessages

        await record.fill(patch).save()

        return new UserPreferenceResource(record ?? {})
            .additional({ status: 'success', message: 'Preferences updated', code: 202 })
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
