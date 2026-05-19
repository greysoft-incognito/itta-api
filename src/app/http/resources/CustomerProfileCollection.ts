import { ResourceCollection } from 'resora'
import CustomerProfileResource from './CustomerProfileResource'

/**
 * CustomerProfileCollection
 */
export default class CustomerProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = CustomerProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CustomerProfileCollection
     */
    data () {
        return this.toObject()
    }
}
