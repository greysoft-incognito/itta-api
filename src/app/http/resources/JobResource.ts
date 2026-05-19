import { Resource } from 'resora'

/**
 * JobResource
 */
export default class JobResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof JobResource
     */
    data () {
        return this.toObject()
    }
}
