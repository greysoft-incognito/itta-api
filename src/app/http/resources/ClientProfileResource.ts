import { Resource } from 'resora'

/**
 * ClientProfileResource
 */
export default class ClientProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ClientProfileResource
     */
    data () {
        return this.toObject()
    }
}
