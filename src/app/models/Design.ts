import { CastMap, Model } from 'arkormx'

export class Design extends Model {
    protected static override table = 'designs'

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

    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        sizes: 'json',
        images: 'json',
    }
}
