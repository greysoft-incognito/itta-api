import { Model } from 'arkormx'
import { Permission } from './Permission'

/** Join: a permission granted by a role. */
export class RolePermission extends Model {
    protected static table = 'role_permissions'

    declare id: string
    declare roleId: string
    declare permissionId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        roleId: 'role_id',
        permissionId: 'permission_id',
    }

    permission () {
        return this.belongsTo(Permission, 'permissionId', 'id')
    }
}
