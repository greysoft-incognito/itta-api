import { Resource } from 'resora'

/**
 * FashioneerResource
 */
export default class FashioneerResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FashioneerResource
     */
    data () {
        return this.toObject()
    }
}
