import { Permission } from '@app/models/Permission'
import { Role } from '@app/models/Role'
import { RolePermission } from '@app/models/RolePermission'
import { User } from '@app/models/User'

/** Wildcard permission — grants everything; held by the `superadmin` role. */
export const WILDCARD = '*'

/**
 * The admin permission catalog — the atomic capabilities every `/admin/*` route
 * and dashboard control checks. `*` is the wildcard (superadmin). This list is
 * the source of truth; {@link syncRbacCatalog} seeds it into the DB.
 */
export const PERMISSIONS: { key: string; description: string }[] = [
  { key: WILDCARD, description: 'All permissions (superadmin)' },
  { key: 'support.manage', description: 'Triage support tickets' },
  { key: 'reports.moderate', description: 'Moderate content reports' },
  { key: 'content.takedown', description: 'Take down flagged content' },
  { key: 'disputes.resolve', description: 'Resolve order disputes' },
  { key: 'refunds.manage', description: 'Issue refunds and view reconciliation' },
  { key: 'gamification.adjust', description: 'Adjust coin balances' },
  { key: 'maintenance.run', description: 'Run maintenance sweeps' },
  { key: 'users.manage', description: 'Manage user accounts' },
  { key: 'kyc.review', description: 'Review KYC submissions' },
  { key: 'entitlements.manage', description: 'Manage subscriptions/entitlements' },
  { key: 'plans.manage', description: 'Manage subscription plans and member subscriptions' },
  { key: 'marketplace.manage', description: 'Oversee marketplace listings and orders' },
  { key: 'delivery.manage', description: 'Dispatch shipments and manage riders' },
  { key: 'metrics.view', description: 'View admin metrics' },
  { key: 'audit.view', description: 'View the admin-action audit trail' },
  { key: 'partners.manage', description: 'Manage measurement API partners' },
  { key: 'admin.manage', description: 'Manage admin roles and permissions' },
]

/** Default roles and the permission keys they bundle. */
export const DEFAULT_ROLES: { key: string; description: string; permissions: string[] }[] = [
  { key: 'superadmin', description: 'Full administrative access', permissions: [WILDCARD] },
  {
    key: 'moderator',
    description: 'Support and content moderation',
    permissions: ['support.manage', 'reports.moderate', 'content.takedown', 'disputes.resolve'],
  },
  { key: 'finance', description: 'Refunds and reconciliation', permissions: ['refunds.manage'] },
  {
    key: 'dispatch',
    description: 'Dispatch runs and manage riders',
    permissions: ['delivery.manage'],
  },
]

export interface ResolvedPermissions {
  grants: Set<string>
  denies: Set<string>
}

interface AuthedUser {
  id: string
  role: string
}

/**
 * Resolve a user's effective permissions: the union of every permission their
 * roles grant, then per-user overrides applied — an individual `deny` wins over a
 * role grant, an individual `grant` adds a one-off capability. A legacy
 * `role === 'admin'` account is bridged to superadmin (wildcard) as a bootstrap
 * convenience.
 */
export async function resolvePermissions(user: AuthedUser): Promise<ResolvedPermissions> {
  const grants = new Set<string>()
  const denies = new Set<string>()

  if (user.role === 'admin') grants.add(WILDCARD)

  // One row + set-based eager loads (roles→permissions, overrides→permission) — no
  // per-role/per-permission N+1, no manual joins.
  const model = await User.query()
    .where({ id: user.id })
    .with(['roles.permissions', 'permissionOverrides.permission'])
    .first()

  if (!model) return { grants, denies }

  const collect = <T>(value: unknown): T[] => (value as { all?(): T[] } | null)?.all?.() ?? []

  for (const role of collect<Role>(model.getAttribute('roles'))) {
    for (const permission of collect<Permission>(role.getAttribute('permissions'))) {
      if (permission.key) grants.add(permission.key)
    }
  }

  for (const override of collect<{ effect: string; getAttribute(k: string): unknown }>(
    model.getAttribute('permissionOverrides'),
  )) {
    const key = (override.getAttribute('permission') as Permission | null)?.key

    if (!key) continue

    if (override.effect === 'deny') denies.add(key)
    else grants.add(key)
  }

  return { grants, denies }
}

/** Whether a resolved set allows a permission (deny overrides; `*` is wildcard). */
export function allows(resolved: ResolvedPermissions, permission: string): boolean {
  if (resolved.denies.has(permission)) return false

  return resolved.grants.has(WILDCARD) || resolved.grants.has(permission)
}

/** Whether the user may perform an action requiring `permission`. */
export async function can(user: AuthedUser, permission: string): Promise<boolean> {
  return allows(await resolvePermissions(user), permission)
}

/** True if the user has any admin access at all (≥1 role or grant). */
export async function isAdmin(user: AuthedUser): Promise<boolean> {
  const { grants } = await resolvePermissions(user)

  return grants.size > 0
}

/**
 * Upsert the permission catalog + default roles into the DB (idempotent). Called
 * by the RBAC seeder and usable from tests that need real roles/permissions.
 */
export async function syncRbacCatalog(): Promise<void> {
  for (const perm of PERMISSIONS) {
    await Permission.query().firstOrCreate(
      { key: perm.key },
      { key: perm.key, description: perm.description },
    )
  }
  for (const def of DEFAULT_ROLES) {
    const role = await Role.query().firstOrCreate(
      { key: def.key },
      { key: def.key, description: def.description },
    )

    for (const key of def.permissions) {
      const permission = await Permission.query().where({ key }).first()

      if (permission) {
        await RolePermission.query().firstOrCreate(
          { roleId: role.id, permissionId: permission.id },
          { roleId: role.id, permissionId: permission.id },
        )
      }
    }
  }
}
