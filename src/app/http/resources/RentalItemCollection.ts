import RentalItemResource from './RentalItemResource'
import { ResourceCollection } from 'resora'

export default class RentalItemCollection extends ResourceCollection {
    collects = RentalItemResource

    data () {
        return this.toObject()
    }
}
