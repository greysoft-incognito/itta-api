import { Model } from 'arkormx'

import { User } from './User'

/**
 * FashionDesigner
 *
 * Attribution metadata referenced by curator submissions (and projected onto the
 * public Design on approval). Not an Itta auth account. Deduped by
 * case-insensitive name; `createdByUserId` records the curator who added it.
 */
export class FashionDesigner extends Model {
    protected static table = 'fashion_designers'

    declare id: string
    declare name: string
    declare origin: string | null
    declare bio: string | null
    declare createdByUserId: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        createdByUserId: 'created_by_user_id',
    }

    createdBy () {
        return this.belongsTo(User, 'createdByUserId', 'id')
    }
}
