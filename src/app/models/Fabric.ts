import { use } from '@arkstack/common/utils'
import { CastMap, Model } from 'arkormx'
import { Likeable } from 'src/traits/Likeable'

export class Fabric extends use(Likeable, Model) {
    protected static table = 'fabrics'

    declare id: string
    declare userId: string
    declare name: string
    declare tag: string
    declare imageUrl?: string
    declare pricePerUnit?: number
    declare tags?: string[]
    declare description?: string
    declare isBookmarked?: boolean

    protected static columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        tags: 'json',
    }
}