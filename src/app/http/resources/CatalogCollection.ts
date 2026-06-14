import CatalogResource from './CatalogResource'
import { ResourceCollection } from 'resora'

/**
 * CatalogCollection
 */
export default class CatalogCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = CatalogResource

    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CatalogCollection
     */
    data () {
        return this.toObject()
    }
}
