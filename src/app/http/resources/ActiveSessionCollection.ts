import ActiveSessionResource from './ActiveSessionResource'
import { ResourceCollection } from 'resora'

export default class ActiveSessionCollection extends ResourceCollection {
    collects = ActiveSessionResource

    data () {
        return this.toObject()
    }
}