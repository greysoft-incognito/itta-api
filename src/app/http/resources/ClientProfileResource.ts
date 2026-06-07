import { Resource } from 'resora'

/**
 * ClientProfileResource
 */
export default class ClientProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ClientProfileResource
     */
    data () {
        return {
            id: this.id,
            userId: this.userId,
            name: this.name,
            location: this.location,
            email: this.email,
            avatarUrl: this.avatarUrl,
            rating: this.rating,
            measurementCode: this.measurementCode,
            gender: this.gender,
            birthday: this.birthday,
            countryRegion: this.countryRegion,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
