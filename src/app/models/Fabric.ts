import { CastMap, Model } from 'arkormx'

export class Fabric extends Model {
    protected static override table = 'fabrics'

    declare userId: string
    declare name: string
    declare tag: string
    declare imageUrl?: string
    declare pricePerUnit?: number
    declare tags?: string[]
    declare description?: string
    declare isBookmarked?: boolean

    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        tags: 'json',
    }
}
