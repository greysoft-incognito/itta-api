import { ResourceCollection } from 'resora'
import SupportTicketResource from './SupportTicketResource'

export default class SupportTicketCollection extends ResourceCollection {
    collects = SupportTicketResource

    data () {
        return this.toObject()
    }
}
