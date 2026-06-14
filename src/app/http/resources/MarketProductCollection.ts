import MarketProductResource from './MarketProductResource'
import { ResourceCollection } from 'resora'

/**
 * MarketProductCollection
 */
export default class MarketProductCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = MarketProductResource

    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof MarketProductCollection
     */
    data () {
        return this.toObject()
    }
}
