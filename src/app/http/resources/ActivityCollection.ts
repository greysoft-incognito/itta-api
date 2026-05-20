import { ResourceCollection } from 'resora'
import ActivityResource from './ActivityResource'

/**
 * ActivityCollection
 */
export default class ActivityCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = ActivityResource

    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ActivityCollection
     */
    data () {
        return this.toObject()
    }
}
