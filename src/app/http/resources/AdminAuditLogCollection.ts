import AdminAuditLogResource from './AdminAuditLogResource'
import { ResourceCollection } from 'resora'

export default class AdminAuditLogCollection extends ResourceCollection {
    collects = AdminAuditLogResource

    data () {
        return this.toObject()
    }
}
