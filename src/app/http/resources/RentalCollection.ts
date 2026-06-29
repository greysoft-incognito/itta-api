import RentalResource from './RentalResource'
import { ResourceCollection } from 'resora'

export default class RentalCollection extends ResourceCollection {
    collects = RentalResource

    data () {
        return this.toObject()
    }
}
