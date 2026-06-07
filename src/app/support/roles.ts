import { RequestException } from '@arkstack/common'

export const USER_ROLES = ['client', 'creator'] as const

export type UserRole = typeof USER_ROLES[number]

export function userRole (role: string): UserRole {
  if (role && USER_ROLES.includes(role as UserRole)) return role as UserRole

  throw new RequestException(`Unsupported user role: ${role}`, 500)
}
