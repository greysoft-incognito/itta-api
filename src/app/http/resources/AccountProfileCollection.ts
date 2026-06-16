import { ResourceCollection } from 'resora'
import AccountProfileResource from './AccountProfileResource'

/**
 * AccountProfileCollection
 */
export default class AccountProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = AccountProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof AccountProfileCollection
     */
    data () {
        return this.toObject()
    }
}
