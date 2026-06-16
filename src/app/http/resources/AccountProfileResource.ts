import { Resource } from 'resora'

/**
 * AccountProfileResource
 */
export default class AccountProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof AccountProfileResource
     */
    data () {
        return this.toObject()
    }
}
