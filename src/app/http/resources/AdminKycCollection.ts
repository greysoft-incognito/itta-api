import AdminKycResource from './AdminKycResource'
import { ResourceCollection } from 'resora'

export default class AdminKycCollection extends ResourceCollection {
    collects = AdminKycResource

    data () {
        return this.toObject()
    }
}
