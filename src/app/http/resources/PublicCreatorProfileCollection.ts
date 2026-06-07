import { ResourceCollection } from 'resora'
import PublicCreatorProfileResource from './PublicCreatorProfileResource'

export default class PublicCreatorProfileCollection extends ResourceCollection {
    collects = PublicCreatorProfileResource

    data () {
        return this.toObject()
    }
}
