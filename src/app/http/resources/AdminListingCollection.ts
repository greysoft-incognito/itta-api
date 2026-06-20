import AdminListingResource from './AdminListingResource'
import { ResourceCollection } from 'resora'

export default class AdminListingCollection extends ResourceCollection {
    collects = AdminListingResource

    data () {
        return this.toObject()
    }
}
