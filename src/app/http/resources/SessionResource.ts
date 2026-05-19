import { Resource } from 'resora'

/**
 * SessionResource
 */
export default class SessionResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof SessionResource
     */
    data () {
        return this.toObject()
    }
}
