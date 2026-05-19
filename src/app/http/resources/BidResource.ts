import { Resource } from 'resora'

/**
 * BidResource
 */
export default class BidResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof BidResource
     */
    data () {
        return this.toObject()
    }
}
