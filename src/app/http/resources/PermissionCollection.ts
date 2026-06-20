import PermissionResource from './PermissionResource'
import { ResourceCollection } from 'resora'

export default class PermissionCollection extends ResourceCollection {
    collects = PermissionResource

    data () {
        return this.toObject()
    }
}
