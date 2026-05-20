import FashioneerResource from './FashioneerResource'
import { ResourceCollection } from 'resora'

/**
 * FashioneerProfileCollection
 */
export default class FashioneerCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
    collects = FashioneerResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FashioneerCollection
     */
    data () {
        return this.toObject()
    }
}
