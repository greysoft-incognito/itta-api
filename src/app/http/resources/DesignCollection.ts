import { ResourceCollection } from 'resora'
import DesignResource from './DesignResource'

/**
 * DesignCollection
 */
export default class DesignCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = DesignResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof DesignCollection
     */
    data () {
        return this.toObject()
    }
}
