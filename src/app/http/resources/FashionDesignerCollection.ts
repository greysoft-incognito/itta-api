import { ResourceCollection } from 'resora'
import FashionDesignerResource from './FashionDesignerResource'

export default class FashionDesignerCollection extends ResourceCollection {
    collects = FashionDesignerResource

    data () {
        return this.toObject()
    }
}
