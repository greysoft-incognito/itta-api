import { describe, expect, it } from 'vitest'

import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import { userRole } from 'src/app/support/roles'
import type { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'

describe('auth contract', () => {
    it('accepts only canonical user roles', () => {
        expect(userRole('client')).toBe('client')
        expect(userRole('creator')).toBe('creator')
        expect(() => userRole('invalid')).toThrow('Unsupported user role')
    })

    it('returns the stable authenticated user shape without password data', () => {
        const user = {
            id: 'user-1',
            firstName: 'Amina',
            lastName: 'Okoye',
            name: 'Amina Okoye',
            email: 'amina@example.com',
            phone: '+2348000000000',
            role: 'client',
            password: 'secret-hash',
            emailVerifiedAt: null,
            phoneVerifiedAt: null,
            createdAt: new Date('2026-06-01T10:00:00.000Z'),
            updatedAt: new Date('2026-06-02T10:00:00.000Z'),
        } as unknown as User

        const data = new AuthUserDataResource(user).data()

        expect(data).toMatchObject({
            id: 'user-1',
            name: 'Amina Okoye',
            email: 'amina@example.com',
            role: 'client',
        })
        expect(data).not.toHaveProperty('password')
    })

    it('rejects cross-account ownership access', () => {
        expect(() => assertOwner('owner-1', 'owner-2')).toThrow(
            'You are not allowed to access this resource'
        )
        expect(() => assertOwner('owner-1', 'owner-1')).not.toThrow()
    })
})
