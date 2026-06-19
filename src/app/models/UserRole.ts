import { Model } from 'arkormx'
import { Role } from './Role'

/** Join: a role assigned to a user. */
export class UserRole extends Model {
    protected static table = 'user_roles'

    declare id: string
    declare userId: string
    declare roleId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        roleId: 'role_id',
    }

    role () {
        return this.belongsTo(Role, 'roleId', 'id')
    }
}
