import { CastMap, Model } from 'arkormx'

import { MarketListing } from './MarketListing'
import { User } from './User'

/**
 * CartItem
 *
 * A persistent marketplace cart line for a user. Uniqueness is enforced on
 * (userId, marketListingId, variantKey), so adding an already-present line
 * increments its quantity instead of duplicating.
 */
export class CartItem extends Model {
    protected static table = 'cart_items'

    declare id: string
    declare userId: string
    declare marketListingId: string
    declare variant?: Record<string, unknown> | null
    declare variantKey: string
    declare quantity: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        marketListingId: 'market_listing_id',
        variantKey: 'variant_key',
    }

    protected override casts: CastMap = {
        variant: 'json',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    listing () {
        return this.belongsTo(MarketListing, 'marketListingId', 'id')
    }
}
