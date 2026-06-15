export const USER_ROLES = ['client', 'creator', 'admin'] as const

export type UserRole = typeof USER_ROLES[number]