import PublicClientProfileResource from './PublicClientProfileResource'
import { ResourceCollection } from 'resora'

/**
 * PublicClientProfileCollection
 */
export default class PublicClientProfileCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = PublicClientProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof PublicClientProfileCollection
     */
    data () {
        return this.toObject()
    }
}
