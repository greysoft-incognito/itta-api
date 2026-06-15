import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'
import { HasFashionId } from '@app/traits/HasFashionId'
import { MarketListing } from './MarketListing'
import { MoneyCast } from './Casts/MoneyCast'
import { ReadyMadeProductFactory } from 'src/database/factories/ReadyMadeProductFactory'

export class ReadyMadeProduct extends use(HasFashionId, Model) {
    protected static table = 'ready_made_products'
    protected static factoryClass = ReadyMadeProductFactory

    declare id: string
    declare name: string
    declare category?: string
    declare price: number
    declare sizes?: string[]
    declare swatch?: string
    declare imageUrl?: string
    declare images?: string[]
    declare variants?: Record<string, unknown>[]
    declare sellerLocation?: string
    declare soldCount?: number
    declare stock?: number | null

    protected override casts: CastMap = {
        sizes: 'json',
        images: 'json',
        variants: 'json',
        price: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(ReadyMadeProduct, 'boot')
    }

    listing () {
        return this.morphOne(MarketListing, 'listable', 'listableId', 'listableType')
    }
}
