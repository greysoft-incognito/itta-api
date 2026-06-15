import ReferralResource from './ReferralResource'
import { ResourceCollection } from 'resora'

/**
 * ReferralCollection
 */
export default class ReferralCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = ReferralResource
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ReferralCollection
     */
    data () {
        return this.toObject()
    }
}
