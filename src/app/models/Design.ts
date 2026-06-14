import { CastMap, Model } from 'arkormx'
import { DesignFactory } from 'src/database/factories/DesignFactory'
import { Likeable } from '@app/traits/Likeable'
import { callTraitMethods, use } from '@arkstack/common/utils'
import { HasFashionId } from '@app/traits/HasFashionId'
import { ProductReview } from './ProductReview'
import { User } from './User'
import { MoneyCast } from './Casts/MoneyCast'

export class Design extends use(Likeable, HasFashionId, Model) {
    protected static table = 'designs'
    protected static factoryClass = DesignFactory

    declare id: string
    declare userId: string
    declare catalogId?: string | null
    declare title: string
    declare price: number
    declare swatch?: string
    declare imageUrl?: string
    declare imageRatio?: string | number
    declare rating?: number
    declare reviewCount?: number
    declare soldCount?: number
    declare isPremium?: boolean
    declare audience?: string
    declare location?: string
    declare category?: string
    declare sizes?: string[]
    declare variants?: Record<string, unknown>[]
    declare tag?: string
    declare description?: string
    declare images?: string[]
    declare designerName?: string

    protected static columns = {
        userId: 'user_id',
        catalogId: 'catalog_id',
    }

    protected override casts: CastMap = {
        sizes: 'json',
        images: 'json',
        variants: 'json',
        price: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(Design, 'boot')
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    reviews () {
        return this.morphMany(ProductReview, 'reviewable', 'reviewableId', 'reviewableType')
    }
}
