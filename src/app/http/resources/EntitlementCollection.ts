import EntitlementResource from './EntitlementResource'
import { ResourceCollection } from 'resora'

export default class EntitlementCollection extends ResourceCollection {
    collects = EntitlementResource

    data () {
        return this.toObject()
    }
}
