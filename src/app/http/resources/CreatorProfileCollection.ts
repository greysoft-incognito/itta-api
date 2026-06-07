import CreatorProfileResource from './CreatorProfileResource'
import { ResourceCollection } from 'resora'

/**
 * CreatorProfileCollection
 */
export default class CreatorProfileCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
    collects = CreatorProfileResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof CreatorProfileCollection
     */
    data () {
        return this.toObject()
    }
}
