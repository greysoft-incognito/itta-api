import { ResourceCollection } from 'resora'
import BidResource from './BidResource'

/**
 * BidCollection
 */
export default class BidCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = BidResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof BidCollection
     */
    data () {
        return this.toObject()
    }
}
