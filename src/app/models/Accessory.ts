import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'
import { AccessoryFactory } from 'src/database/factories/AccessoryFactory'
import { HasFashionId } from '@app/traits/HasFashionId'
import { MarketListing } from './MarketListing'
import { MoneyCast } from './Casts/MoneyCast'

export class Accessory extends use(HasFashionId, Model) {
    protected static table = 'accessories'
    protected static factoryClass = AccessoryFactory

    declare id: string
    declare name: string
    declare category?: string
    declare price: number
    declare swatch?: string
    declare imageUrl?: string
    declare images?: string[]
    declare variants?: Record<string, unknown>[]
    declare sellerLocation?: string
    declare soldCount?: number
    declare stock?: number | null

    protected override casts: CastMap = {
        images: 'json',
        variants: 'json',
        price: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(Accessory, 'boot')
    }

    listing () {
        return this.morphOne(MarketListing, 'listable', 'listableId', 'listableType')
    }
}
