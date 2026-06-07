import { Resource } from 'resora'

/**
 * ActivityResource
 */
export default class ActivityResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ActivityResource
     */
    data () {
        return {
            id: this.id,
            userId: this.userId,
            type: this.type,
            title: this.title,
            description: this.description ?? null,
            icon: this.icon ?? null,
            meta: this.meta ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
