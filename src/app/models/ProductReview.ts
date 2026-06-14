import { Model } from 'arkormx'
import { ProductReviewFactory } from 'src/database/factories/ProductReviewFactory'
import { User } from './User'

/**
 * ProductReview
 *
 * A customer review on a product, polymorphic over Design / Fabric /
 * MarketListing. Rating and review-count aggregates are recomputed on the
 * reviewable by the controller whenever reviews change.
 */
export class ProductReview extends Model {
    protected static table = 'product_reviews'
    protected static factoryClass = ProductReviewFactory

    declare id: string
    declare userId: string
    declare reviewableType: string
    declare reviewableId: string
    declare rating: number
    declare body?: string

    protected static columns = {
        userId: 'user_id',
        reviewableType: 'reviewable_type',
        reviewableId: 'reviewable_id',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    reviewable () {
        return this.morphTo('reviewable', 'reviewableType', 'reviewableId')
    }
}
