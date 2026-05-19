import { Model } from 'arkormx'

export class Fabric extends Model {
    protected static override table = 'fabrics'

    declare name: string
    declare tag: string
    declare imageUrl?: string
    declare pricePerUnit?: number
    declare tags?: string[]
    declare description?: string
    declare isBookmarked?: boolean
}
