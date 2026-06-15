import MarketplaceOrderResource from './MarketplaceOrderResource'
import { ResourceCollection } from 'resora'

/**
 * MarketplaceOrderCollection
 */
export default class MarketplaceOrderCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = MarketplaceOrderResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof MarketplaceOrderCollection
     */
    data () {
        return this.toObject()
    }
}
