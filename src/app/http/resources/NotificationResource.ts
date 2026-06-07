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
            type: this.type,
            title: this.title,
            message: this.description,
            actionText: this.actionText,
            actionLink: this.actionLink,
            meta: this.meta,
            read: this.readAt,
            readAt: this.readAt,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
