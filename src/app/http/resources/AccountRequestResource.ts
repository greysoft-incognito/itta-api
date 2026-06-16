import { Resource } from 'resora'

/**
 * AccountRequestResource
 */
export default class AccountRequestResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof AccountRequestResource
     */
    data () {
        return this.toObject()
    }
}
