import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'
import { CatalogFactory } from 'src/database/factories/CatalogFactory'
import { Design } from './Design'
import { HasFashionId } from '@app/traits/HasFashionId'
import { User } from './User'

export class Catalog extends use(HasFashionId, Model) {
    protected static table = 'catalogs'
    protected static factoryClass = CatalogFactory

    declare id: string
    declare userId: string
    declare name: string
    declare visibility: 'public' | 'premium'
    declare previewSwatches?: string[]
    declare viewCount?: number
    declare archived?: boolean

    protected static columns = {
        userId: 'user_id',
        viewCount: 'view_count',
    }

    protected override casts: CastMap = {
        previewSwatches: 'json',
    }

    protected static boot () {
        callTraitMethods(Catalog, 'boot')
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    designs () {
        return this.hasMany(Design, 'catalogId', 'id')
    }
}
