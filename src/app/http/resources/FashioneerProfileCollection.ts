import FashioneerProfileResource from './FashioneerProfileResource'
import { ResourceCollection } from 'resora'

/**
 * FashioneerProfileCollection
 */
export default class FashioneerProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
    collects = FashioneerProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FashioneerProfileCollection
     */
    data () {
        return this.toObject()
    }
}
