import { ResourceCollection } from 'resora'

/**
 * UserPreferenceCollection
 */
export default class UserPreferenceCollection extends ResourceCollection {
    
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof UserPreferenceCollection
     */
    data () {
        return this.toObject()
    }
}
