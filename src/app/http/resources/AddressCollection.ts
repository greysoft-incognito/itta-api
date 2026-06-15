import AddressResource from './AddressResource'
import { ResourceCollection } from 'resora'

export default class AddressCollection extends ResourceCollection {
    collects = AddressResource

    data () {
        return this.toObject()
    }
}
