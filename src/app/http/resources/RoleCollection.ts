import RoleResource from './RoleResource'
import { ResourceCollection } from 'resora'

export default class RoleCollection extends ResourceCollection {
    collects = RoleResource

    data () {
        return this.toObject()
    }
}
