import CollectionResource from './CollectionResource'
import { ResourceCollection } from 'resora'

export default class CollectionCollection extends ResourceCollection {
    collects = CollectionResource

    data () {
        return this.toObject()
    }
}
