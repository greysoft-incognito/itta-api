import { ResourceCollection } from 'resora'
import MarketplaceOrderResource from './MarketplaceOrderResource'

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
