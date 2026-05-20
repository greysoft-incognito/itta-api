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
        const data = this.toObject()

        return {
            ...data,
            message: data.description,
            read: Boolean(data.readAt),
        }
    }
}
