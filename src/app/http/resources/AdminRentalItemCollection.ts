import AdminRentalItemResource from './AdminRentalItemResource'
import { ResourceCollection } from 'resora'

export default class AdminRentalItemCollection extends ResourceCollection {
    collects = AdminRentalItemResource

    data () {
        return this.toObject()
    }
}
