import TailorInboxResource from './TailorInboxResource'
import { ResourceCollection } from 'resora'

export default class TailorInboxCollection extends ResourceCollection {
    collects = TailorInboxResource

    data () {
        return this.toObject()
    }
}
