import DesignResource from './DesignResource'
import { ResourceCollection } from 'resora'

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
