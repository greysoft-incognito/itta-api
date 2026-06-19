import RefundResource from './RefundResource'
import { ResourceCollection } from 'resora'

export default class RefundCollection extends ResourceCollection {
    collects = RefundResource

    data () {
        return this.toObject()
    }
}
