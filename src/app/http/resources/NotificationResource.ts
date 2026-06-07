import { Resource } from 'resora'

/**
 * NotificationResource
 */
export default class NotificationResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof NotificationResource
     */
    data () {
        return {
            id: this.id,
            userId: this.userId,
            type: this.type ?? null,
            title: this.title,
            message: this.description,
            actionText: this.actionText ?? null,
            actionLink: this.actionLink ?? null,
            meta: this.meta ?? null,
            read: Boolean(this.readAt),
            readAt: this.readAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
