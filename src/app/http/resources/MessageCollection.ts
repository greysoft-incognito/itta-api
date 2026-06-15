import MessageResource from './MessageResource'
import { ResourceCollection } from 'resora'

export default class MessageCollection extends ResourceCollection {
    collects = MessageResource

    data () {
        return this.toObject()
    }
}
