import { ResourceCollection } from 'resora'
import FabricResource from './FabricResource'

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
