export const USER_ROLES = ['client', 'tailor', 'seller', 'curator', 'admin'] as const

export type UserRole = typeof USER_ROLES[number]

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
