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
        return this.toObject()
    }
}
