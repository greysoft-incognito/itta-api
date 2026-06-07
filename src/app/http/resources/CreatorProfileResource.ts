import { Resource } from 'resora'

/**
 * CreatorProfileResource
 */
export default class CreatorProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CreatorProfileResource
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
            specialties: this.specialties ?? [],
            serviceInfo: this.serviceInfo,
            verified: this.verified,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
