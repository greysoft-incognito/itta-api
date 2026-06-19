import CoinAdjustmentResource from './CoinAdjustmentResource'
import { ResourceCollection } from 'resora'

export default class CoinAdjustmentCollection extends ResourceCollection {
    collects = CoinAdjustmentResource

    data () {
        return this.toObject()
    }
}
