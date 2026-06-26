import { ResourceCollection } from 'resora'
import PublicTailorProfileResource from './PublicTailorProfileResource'

export default class PublicTailorProfileCollection extends ResourceCollection {
    collects = PublicTailorProfileResource

    data () {
        return this.toObject()
    }
}
