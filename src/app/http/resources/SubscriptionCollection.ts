import { ResourceCollection } from 'resora'
import SubscriptionResource from './SubscriptionResource'

export default class SubscriptionCollection extends ResourceCollection {
    collects = SubscriptionResource

    data () {
        return this.toObject()
    }
}
