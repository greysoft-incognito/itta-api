import { callTraitMethods, use } from '@arkstack/common/utils'
import { CastMap, Model } from 'arkormx'
import { FabricFactory } from 'src/database/factories/FabricFactory'
import { Likeable } from 'src/app/traits/Likeable'
import { HasFashionId } from 'src/app/traits/HasFashionId'
import { MoneyCast } from './Casts/MoneyCast'

export class Fabric extends use(Likeable, HasFashionId, Model) {
    protected static table = 'fabrics'
    protected static factoryClass = FabricFactory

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
        pricePerUnit: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(Fabric, 'boot')
    }
}
