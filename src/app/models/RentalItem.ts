import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'
import { Rental } from './Rental'
import { User } from './User'

export type RentalCategory =
    | 'dress' | 'suit' | 'traditional' | 'jewelry' | 'shoes' | 'bag' | 'accessory'

/**
 * RentalItem
 *
 * A piece a seller lists for rent. `pricePerDay`/`deposit` are whole naira
 * (MoneyCast). Seller identity is denormalised so browse cards render without a
 * join; `bookedWindows` is derived from active {@link Rental}s, not stored.
 */
export class RentalItem extends Model {
    protected static table = 'rental_items'

    declare id: string
    declare fashionId: string
    declare sellerId: string
    declare sellerName: string
    declare sellerLocation?: string | null
    declare name: string
    declare description: string
    declare category: RentalCategory
    declare swatch: string
    declare imageUrl?: string | null
    declare images?: string[] | null
    declare pricePerDay: number
    declare deposit: number
    declare minDays: number
    declare maxDays: number
    declare rating?: number | null
    declare reviewCount: number
    declare published: boolean
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        fashionId: 'fashion_id',
        sellerId: 'seller_id',
        sellerName: 'seller_name',
        sellerLocation: 'seller_location',
        imageUrl: 'image_url',
        pricePerDay: 'price_per_day',
        minDays: 'min_days',
        maxDays: 'max_days',
        reviewCount: 'review_count',
    }

    protected override casts: CastMap = {
        pricePerDay: MoneyCast,
        deposit: MoneyCast,
        images: 'json',
    }

    seller () {
        return this.belongsTo(User, 'sellerId', 'id')
    }

    bookings () {
        return this.hasMany(Rental, 'itemId', 'id')
    }
}
