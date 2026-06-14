import CreatorInboxResource from './CreatorInboxResource'
import { ResourceCollection } from 'resora'

export default class CreatorInboxCollection extends ResourceCollection {
    collects = CreatorInboxResource

    data () {
        return this.toObject()
    }
}
