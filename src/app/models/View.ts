import { Model } from '@arkstack/database'
import { User } from './User'

/**
 * View
 *
 * A single polymorphic view event against a Viewable model (Design, Catalog, …).
 * `viewableType` is the owner's class name (e.g. "Design"), matching how the
 * Viewable trait tags rows. `userId` is nullable — anonymous views still count.
 */
export class View extends Model {
    protected static override table = 'views'

    declare id: string
    declare userId: string | null
    declare viewableType: string
    declare viewableId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static override columns = {
        userId: 'user_id',
        viewableType: 'viewable_type',
        viewableId: 'viewable_id',
    }

    public user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}
