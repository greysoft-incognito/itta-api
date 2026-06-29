import { ResourceCollection } from 'resora'
import TailorPayoutResource from './TailorPayoutResource'

export default class TailorPayoutCollection extends ResourceCollection {
    collects = TailorPayoutResource

    data () {
        return this.toObject()
    }
}
