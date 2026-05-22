import FabricResource from './FabricResource'
import { ResourceCollection } from 'resora'

/**
 * FabricCollection
 */
export default class FabricCollection extends ResourceCollection {

    /**
     * The resource that this collection collects.
     */
    collects = FabricResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FabricCollection
     */
    data () {
        return this.toObject()
    }
}
