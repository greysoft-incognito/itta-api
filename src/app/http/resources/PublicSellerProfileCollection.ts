import { ResourceCollection } from 'resora'
import PublicSellerProfileResource from './PublicSellerProfileResource'

export default class PublicSellerProfileCollection extends ResourceCollection {
    collects = PublicSellerProfileResource

    data () {
        return this.toObject()
    }
}
