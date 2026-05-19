import { Resource } from 'resora'

/**
 * FashioneerProfileResource
 */
export default class FashioneerProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FashioneerProfileResource
     */
    data () {
        return this.toObject()
    }
}
