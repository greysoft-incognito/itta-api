import TailorProfileResource from './TailorProfileResource'
import { ResourceCollection } from 'resora'

/**
 * TailorProfileCollection
 */
export default class TailorProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
    collects = TailorProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof TailorProfileCollection
     */
    data () {
        return this.toObject()
    }
}
