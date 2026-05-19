import { Resource } from 'resora'

/**
 * FabricResource
 */
export default class FabricResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FabricResource
     */
    data () {
        return this.toObject()
    }
}
