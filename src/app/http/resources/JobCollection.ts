import { ResourceCollection } from 'resora'
import JobResource from './JobResource'

/**
 * JobCollection
 */
export default class JobCollection extends ResourceCollection {
    /**
 * The resource that this collection collects.
 */
collects = JobResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof JobCollection
     */
    data () {
        return this.toObject()
    }
}
