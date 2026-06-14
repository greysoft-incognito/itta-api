import ProductReviewResource from './ProductReviewResource'
import { ResourceCollection } from 'resora'

/**
 * ProductReviewCollection
 */
export default class ProductReviewCollection extends ResourceCollection {
    /**
     * The resource that this collection collects.
     */
    collects = ProductReviewResource

    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof ProductReviewCollection
     */
    data () {
        return this.toObject()
    }
}
