import { callTraitMethods, use } from '@arkstack/common/utils'
import { CastMap, Model } from 'arkormx'
import { FabricFactory } from 'src/database/factories/FabricFactory'
import { Likeable } from 'src/app/traits/Likeable'
import { HasFashionId } from 'src/app/traits/HasFashionId'
import { MarketListing } from './MarketListing'
import { Reviewable } from 'src/app/traits/Reviewable'
import { MoneyCast } from './Casts/MoneyCast'

export class Fabric extends use(Likeable, HasFashionId, Reviewable, Model) {
    protected static table = 'fabrics'
    protected static factoryClass = FabricFactory

    declare id: string
    declare userId: string
    declare name: string
    declare tag: string
    declare category?: string
    declare unit?: string
    declare swatch?: string
    declare imageUrl?: string
    declare images?: string[]
    declare pricePerUnit?: number
    declare sellerLocation?: string
    declare soldCount?: number
    declare stock?: number | null
    declare colorVariants?: Record<string, unknown>[]
    declare tags?: string[]
    declare description?: string

    protected static columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        tags: 'json',
        images: 'json',
        colorVariants: 'json',
        pricePerUnit: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(Fabric, 'boot')
    }

    listing () {
        return this.morphOne(MarketListing, 'listable', 'listableId', 'listableType')
    }
}
