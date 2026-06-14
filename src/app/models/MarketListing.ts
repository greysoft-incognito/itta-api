import { CastMap, Model } from 'arkormx'
import { MarketListingFactory } from 'src/database/factories/MarketListingFactory'
import { MoneyCast } from './Casts/MoneyCast'
import { ProductReview } from './ProductReview'
import { User } from './User'

export type MarketKind = 'ready-made' | 'fabric' | 'accessory'

/**
 * MarketListing
 *
 * Thin polymorphic index that unifies marketplace products. Each listing points
 * at a per-kind detail record (Fabric, ReadyMadeProduct, Accessory) which owns
 * the product fields and Fashion ID. Listables are loaded explicitly per kind
 * (see MarketplaceController) rather than via nested morphTo eager loading.
 */
export class MarketListing extends Model {
    protected static table = 'market_listings'
    protected static factoryClass = MarketListingFactory

    declare id: string
    declare userId: string
    declare kind: MarketKind
    declare listableType: string
    declare listableId: string
    declare name: string
    declare category?: string
    declare price: number
    declare sellerLocation?: string
    declare rating?: number
    declare reviewCount?: number
    declare soldCount?: number

    protected static columns = {
        userId: 'user_id',
        listableType: 'listable_type',
        listableId: 'listable_id',
        sellerLocation: 'seller_location',
    }

    protected override casts: CastMap = {
        price: MoneyCast,
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    listable () {
        return this.morphTo('listable', 'listableType', 'listableId')
    }

    reviews () {
        return this.morphMany(ProductReview, 'reviewable', 'reviewableId', 'reviewableType')
    }
}
