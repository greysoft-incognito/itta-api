import { ResourceCollection } from 'resora'
import ClientProfileResource from './ClientProfileResource'

/**
 * ClientProfileCollection
 */
export default class ClientProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = ClientProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ClientProfileCollection
     */
    data () {
        return this.toObject()
    }
}
