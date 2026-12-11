import { BaseController } from '@controllers/BaseController'
import { Permission } from '@app/models/Permission'
import PermissionCollection from 'src/app/http/resources/PermissionCollection'
import { RequestException } from '@arkstack/common'
import { Role } from '@app/models/Role'
import RoleCollection from 'src/app/http/resources/RoleCollection'
import { RolePermission } from '@app/models/RolePermission'
import RoleResource from 'src/app/http/resources/RoleResource'
import AccessUserCollection from 'src/app/http/resources/AccessUserCollection'
import { User } from '@app/models/User'
import { UserPermission } from '@app/models/UserPermission'
import { UserRole } from '@app/models/UserRole'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'
import { resolvePermissions } from '@app/support/permissions'

const EFFECTS = ['grant', 'deny']

/**
 * Admin/AccessController
 *
 * Manage the RBAC graph: the permission catalog, role bundles, and per-user role
 * assignments + permission overrides. All routes require `admin.manage` and are
 * host-gated + audited like the rest of `/admin`. Roles and permissions are
 * addressed by their stable `key`.
 */
export default class AdminAccessController extends BaseController {
  /** The caller's own effective permissions — drives what the admin SPA renders. */
  async me() {
    const { grants, denies } = await resolvePermissions(this.ctx.req.user!)
    const permissions = [...grants].filter((key) => !denies.has(key)).sort()

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: { permissions, isAdmin: permissions.length > 0 },
    }
  }

  /** The full permission catalog. */
  async permissions() {
    const permissions = await Permission.query().orderBy({ key: 'asc' }).get()

    return new PermissionCollection(permissions).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Every role with its bundled permission keys and how many users hold it. */
  async roles() {
    const roles = await Role.query()
      .with('permissions')
      .withCount('users as userCount')
      .orderBy({ key: 'asc' })
      .get()

    return new RoleCollection(roles).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Create a role and link its permission set. */
  async createRole() {
    const data = await this.validate({
      key: ['required', 'string', 'max:60'],
      description: ['nullable', 'string', 'max:200'],
      permissions: ['nullable', 'array'],
    })

    if (await Role.query().where({ key: data.key }).first()) {
      throw new RequestException('A role with that key already exists', 422)
    }

    const role = await new Role()
      .fill({ key: data.key, description: data.description ?? null })
      .save()

    await this.syncRolePermissions(role, data.permissions)
    await recordAdminAction(this.ctx, {
      action: 'role.create',
      targetType: 'Role',
      targetId: role.id,
      meta: { key: role.key },
    })

    return this.roleResponse(role, 'Role created', 201)
  }

  /** Update a role's description and/or replace its permission set. */
  async updateRole() {
    const role = await this.resolveRole()
    const data = await this.validate({
      description: ['nullable', 'string', 'max:200'],
      permissions: ['nullable', 'array'],
    })

    if (data.description !== undefined)
      await role.fill({ description: data.description ?? null }).save()

    if (Array.isArray(data.permissions)) await this.syncRolePermissions(role, data.permissions)
    await recordAdminAction(this.ctx, {
      action: 'role.update',
      targetType: 'Role',
      targetId: role.id,
      meta: { key: role.key },
    })

    return this.roleResponse(role, 'Role updated')
  }

  /** Delete a role (cascades its permission links and user assignments). */
  async deleteRole() {
    const role = await this.resolveRole()
    const key = role.key
    const id = role.id

    await role.delete()
    await recordAdminAction(this.ctx, {
      action: 'role.delete',
      targetType: 'Role',
      targetId: id,
      meta: { key },
    })

    return { status: 'success', message: 'Role deleted', code: 200, data: { key } }
  }

  /**
   * Users holding a role, a permission override, or the legacy `admin` account
   * role, with `?q=` over name/email and `?role=` to narrow to one role.
   */
  async users() {
    const q = this.query.q ? `%${String(this.query.q)}%` : null
    const role = this.query.role ? String(this.query.role) : null

    const paginator = await User.query()
      .whereRaw(
        `(
          role = 'admin'
          OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = users.id)
          OR EXISTS (SELECT 1 FROM user_permissions up WHERE up.user_id = users.id)
        )`,
      )
      .when(q, (query) =>
        query.whereRaw(`(CONCAT_WS(' ', first_name, last_name) ILIKE ? OR email ILIKE ?)`, [q, q]),
      )
      .when(role, (query) =>
        query.whereRaw(
          `EXISTS (
            SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
            WHERE ur.user_id = users.id AND r.key = ?
          )`,
          [role],
        ),
      )
      .with(['roles', 'permissionOverrides.permission'])
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new AccessUserCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** A user's roles, individual overrides, and resolved effective permissions. */
  async userAccess() {
    const user = await this.resolveUser()
    const roles = (await UserRole.query().where({ userId: user.id }).with('role').get()).all()
    const overrides = (
      await UserPermission.query().where({ userId: user.id }).with('permission').get()
    ).all()
    const resolved = await resolvePermissions(user)

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        userId: user.id,
        roles: roles.map((r) => (r.getAttribute('role') as Role | null)?.key).filter(Boolean),
        overrides: overrides
          .map((o) => ({
            key: (o.getAttribute('permission') as Permission | null)?.key,
            effect: o.effect,
          }))
          .filter((o) => o.key),
        grants: [...resolved.grants].sort(),
        denies: [...resolved.denies].sort(),
      },
    }
  }

  /** Assign a role to a user (idempotent). */
  async assignRole() {
    const user = await this.resolveUser()
    const { role: key } = await this.validate({ role: ['required', 'string'] })
    const role = await Role.query().where({ key }).firstOrFail()

    await UserRole.query().firstOrCreate(
      { userId: user.id, roleId: role.id },
      { userId: user.id, roleId: role.id },
    )
    await recordAdminAction(this.ctx, {
      action: 'user.role.assign',
      targetType: 'User',
      targetId: user.id,
      meta: { role: key },
    })

    return {
      status: 'success',
      message: 'Role assigned',
      code: 200,
      data: { userId: user.id, role: key },
    }
  }

  /** Revoke a role from a user. */
  async revokeRole() {
    const user = await this.resolveUser()
    const role = await Role.query()
      .where({ key: String(this.params.role) })
      .first()

    if (role) await UserRole.query().where({ userId: user.id, roleId: role.id }).delete()
    await recordAdminAction(this.ctx, {
      action: 'user.role.revoke',
      targetType: 'User',
      targetId: user.id,
      meta: { role: String(this.params.role) },
    })

    return {
      status: 'success',
      message: 'Role revoked',
      code: 200,
      data: { userId: user.id, role: String(this.params.role) },
    }
  }

  /** Set a per-user permission override (grant/deny) — overrides role-derived access. */
  async setPermission() {
    const user = await this.resolveUser()
    const data = await this.validate({
      key: ['required', 'string'],
      effect: ['required', `in:${EFFECTS.join(',')}`],
    })
    const permission = await Permission.query().where({ key: data.key }).first()

    if (!permission) throw new RequestException('Unknown permission', 422)

    const existing = await UserPermission.query()
      .where({ userId: user.id, permissionId: permission.id })
      .first()

    if (existing) await existing.fill({ effect: data.effect }).save()
    else
      await new UserPermission()
        .fill({ userId: user.id, permissionId: permission.id, effect: data.effect })
        .save()
    await recordAdminAction(this.ctx, {
      action: 'user.permission.set',
      targetType: 'User',
      targetId: user.id,
      meta: { key: data.key, effect: data.effect },
    })

    return {
      status: 'success',
      message: 'Permission set',
      code: 200,
      data: { userId: user.id, key: data.key, effect: data.effect },
    }
  }

  /** Clear a per-user permission override (falls back to role-derived access). */
  async clearPermission() {
    const user = await this.resolveUser()
    const permission = await Permission.query()
      .where({ key: String(this.params.permission) })
      .first()

    if (permission)
      await UserPermission.query().where({ userId: user.id, permissionId: permission.id }).delete()
    await recordAdminAction(this.ctx, {
      action: 'user.permission.clear',
      targetType: 'User',
      targetId: user.id,
      meta: { key: String(this.params.permission) },
    })

    return {
      status: 'success',
      message: 'Permission cleared',
      code: 200,
      data: { userId: user.id, key: String(this.params.permission) },
    }
  }

  /** Reconcile a role's permission set to exactly `keys` (unknown keys ignored). */
  private async syncRolePermissions(role: Role, keys: unknown): Promise<void> {
    if (!Array.isArray(keys)) return
    const wanted = (await Permission.query().whereIn('key', keys.map(String)).get()).all()
    const wantedIds = new Set(wanted.map((p) => String(p.id)))

    const existing = (await RolePermission.query().where({ roleId: role.id }).get()).all()
    const existingIds = new Set(existing.map((rp) => String(rp.getAttribute('permissionId'))))

    for (const rp of existing) {
      if (!wantedIds.has(String(rp.getAttribute('permissionId')))) await rp.delete()
    }
    for (const permission of wanted) {
      if (!existingIds.has(String(permission.id))) {
        await new RolePermission().fill({ roleId: role.id, permissionId: permission.id }).save()
      }
    }
  }

  private resolveRole(): Promise<Role> {
    return Role.query()
      .where({ key: String(this.params.role) })
      .firstOrFail()
  }

  private resolveUser(): Promise<User> {
    return User.query().findOrFail(String(this.params.user))
  }

  private async roleResponse(role: Role, message: string, code = 200) {
    await role.load('permissions')
    const resource = new RoleResource(role).additional({
      status: 'success',
      message,
      code,
    })

    return code === 200 ? resource : resource.response().setStatusCode(code)
  }
}
