import { Resource } from 'resora'

/**
 * SewRequestResource
 */
export default class SewRequestResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof SewRequestResource
     */
    data () {
        return this.toObject()
    }
}
