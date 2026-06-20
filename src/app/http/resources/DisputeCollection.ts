import DisputeResource from './DisputeResource'
import { ResourceCollection } from 'resora'

export default class DisputeCollection extends ResourceCollection {
    collects = DisputeResource

    data () {
        return this.toObject()
    }
}
