import { ResourceCollection } from 'resora'
import SellerPayoutResource from './SellerPayoutResource'

export default class SellerPayoutCollection extends ResourceCollection {
    collects = SellerPayoutResource

    data () {
        return this.toObject()
    }
}
