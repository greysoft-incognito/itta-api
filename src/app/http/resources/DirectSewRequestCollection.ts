import DirectSewRequestResource from './DirectSewRequestResource'
import { ResourceCollection } from 'resora'

export default class DirectSewRequestCollection extends ResourceCollection {
    collects = DirectSewRequestResource

    data () {
        return this.toObject()
    }
}
