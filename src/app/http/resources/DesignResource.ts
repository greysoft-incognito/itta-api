import { Resource } from 'resora'

/**
 * DesignResource
 */
export default class DesignResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof DesignResource
     */
    data () {
        return this.toObject()
    }
}
