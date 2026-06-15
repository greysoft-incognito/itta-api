import ConversationResource from './ConversationResource'
import { ResourceCollection } from 'resora'

export default class ConversationCollection extends ResourceCollection {
    collects = ConversationResource

    data () {
        return this.toObject()
    }
}
