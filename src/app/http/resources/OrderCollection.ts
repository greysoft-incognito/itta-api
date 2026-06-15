import OrderResource from './OrderResource'
import { ResourceCollection } from 'resora'

export default class OrderCollection extends ResourceCollection {
    collects = OrderResource

    data () {
        return this.toObject()
    }
}
