import { ResourceCollection } from 'resora'
import SewRequestResource from './SewRequestResource'

/**
 * SewRequestCollection
 */
export default class SewRequestCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = SewRequestResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof SewRequestCollection
     */
    data () {
        return this.toObject()
    }
}
