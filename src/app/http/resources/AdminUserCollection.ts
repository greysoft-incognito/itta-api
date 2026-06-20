import AdminUserResource from './AdminUserResource'
import { ResourceCollection } from 'resora'

export default class AdminUserCollection extends ResourceCollection {
    collects = AdminUserResource

    data () {
        return this.toObject()
    }
}
