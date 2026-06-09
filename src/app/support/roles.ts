export const USER_ROLES = ['client', 'creator'] as const

export type UserRole = typeof USER_ROLES[number]