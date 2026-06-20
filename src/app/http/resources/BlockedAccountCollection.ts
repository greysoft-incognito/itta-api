import BlockedAccountResource from './BlockedAccountResource'
import { ResourceCollection } from 'resora'

export default class BlockedAccountCollection extends ResourceCollection {
    collects = BlockedAccountResource

    data () {
        return this.toObject()
    }
}
