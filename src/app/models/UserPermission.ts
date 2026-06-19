import { Model } from 'arkormx'
import { Permission } from './Permission'

export type PermissionEffect = 'grant' | 'deny'

/** Per-user permission override. `deny` removes a capability even if a role grants it. */
export class UserPermission extends Model {
    protected static table = 'user_permissions'

    declare id: string
    declare userId: string
    declare permissionId: string
    declare effect: PermissionEffect
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        permissionId: 'permission_id',
    }

    permission () {
        return this.belongsTo(Permission, 'permissionId', 'id')
    }
}
