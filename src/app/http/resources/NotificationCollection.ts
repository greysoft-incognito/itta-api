import { ResourceCollection } from 'resora'
import NotificationResource from './NotificationResource'

/**
 * NotificationCollection
 */
export default class NotificationCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = NotificationResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof NotificationCollection
     */
    data () {
        return this.toObject()
    }
}
