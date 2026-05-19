import { Resource } from 'resora'

/**
 * CustomerProfileResource
 */
export default class CustomerProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CustomerProfileResource
     */
    data () {
        return this.toObject()
    }
}
