import { ProfileVisibility, UserPreference } from '@app/models/UserPreference'

import { BaseController } from '@controllers/BaseController'

const VISIBILITIES: ProfileVisibility[] = ['public', 'followers']

interface PreferenceView {
    region: { country: string, currency: string, language: string }
    privacy: { visibility: ProfileVisibility, showMeasurements: boolean, allowMessages: boolean }
}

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

        return { status: 'success', message: 'OK', code: 200, data: this.view(record) }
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

        return { status: 'success', message: 'Preferences updated', code: 200, data: this.view(record) }
    }

    private view (record: UserPreference | null): PreferenceView {
        return {
            region: {
                country: record?.country ?? 'Nigeria',
                currency: record?.currency ?? 'NGN',
                language: record?.language ?? 'English',
            },
            privacy: {
                visibility: record?.profileVisibility ?? 'public',
                showMeasurements: record?.showMeasurements ?? false,
                allowMessages: record?.allowMessages ?? true,
            },
        }
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
