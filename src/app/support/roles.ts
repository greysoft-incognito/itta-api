export const USER_ROLES = ['client', 'tailor', 'seller', 'curator', 'admin'] as const

export type UserRole = typeof USER_ROLES[number]

/**
 * Roles a person can self-link and switch between from their own account. Each is
 * backed by one profile row, unique per `(user, role)` — so a person holds at most
 * one of each. `seller` joins this set in Phase 14 once `SellerProfile` exists;
 * `curator` is admin-provisioned (Phase 15), so it is intentionally not self-serve.
 */
export const SELF_SERVE_ROLES = ['client', 'tailor'] as const

export type SelfServeRole = typeof SELF_SERVE_ROLES[number]

export const ROLE_LABELS: Record<UserRole, string> = {
    client: 'Client',
    tailor: 'Tailor',
    seller: 'Seller',
    curator: 'Curator',
    admin: 'Admin',
}

/** Human label for a role, tolerant of legacy aliases. */
export function roleLabel(role: UserRole | string | null | undefined): string {
    return ROLE_LABELS[role as UserRole] ?? role
}
