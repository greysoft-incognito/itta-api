import { Resource } from 'resora'

/**
 * UserPreferenceResource
 */
export default class UserPreferenceResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof UserPreferenceResource
     */
    data () {
        return {
            region: {
                country: this.country ?? 'Nigeria',
                currency: this.currency ?? 'NGN',
                language: this.language ?? 'English',
            },
            privacy: {
                visibility: this.profileVisibility ?? 'public',
                showMeasurements: this.showMeasurements ?? false,
                allowMessages: this.allowMessages ?? true,
            },
        }
    }
}
