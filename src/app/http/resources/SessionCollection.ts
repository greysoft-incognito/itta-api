import { ResourceCollection } from 'resora'
import SessionResource from './SessionResource'

/**
 * SessionCollection
 */
export default class SessionCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = SessionResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof SessionCollection
     */
    data () {
        return this.toObject()
    }
}
