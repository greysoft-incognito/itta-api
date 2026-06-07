import { Resource } from 'resora'

/**
 * CreatorProfileResource
 */
export default class CreatorProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CreatorProfileResource
     */
    data () {
        return this.toObject()
    }
}
