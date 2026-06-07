import { CastMap, Model } from 'arkormx'
import { DesignFactory } from 'src/database/factories/DesignFactory'
import { Likeable } from 'src/traits/Likeable'
import { use } from '@arkstack/common/utils'

export class Design extends use(Likeable, Model) {
    protected static table = 'designs'
    protected static factoryClass = DesignFactory

    declare id: string
    declare userId: string
    declare title: string
    declare price: number
    declare imageUrl?: string
    declare imageRatio?: string | number
    declare rating?: number
    declare sewedCount?: number
    declare audience?: string
    declare location?: string
    declare category?: string
    declare sizes?: string[]
    declare tag?: string
    declare description?: string
    declare images?: string[]
    declare isBookmarked?: boolean
    declare designerName?: string

    protected static columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        sizes: 'json',
        images: 'json',
    }
}
