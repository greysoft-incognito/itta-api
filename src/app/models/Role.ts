import { Model } from 'arkormx'
import { Permission } from './Permission'
import { User } from './User'

/** A named bundle of permissions (e.g. `moderator`, `finance`, `superadmin`). */
export class Role extends Model {
  protected static table = 'roles'

  declare id: string
  declare key: string
  declare description?: string | null
  declare createdAt: Date
  declare updatedAt: Date

  permissions() {
    return this.belongsToMany(Permission, 'role_permissions', 'role_id', 'permission_id')
  }

  users() {
    return this.belongsToMany(User, 'user_roles', 'role_id', 'user_id')
  }
}
