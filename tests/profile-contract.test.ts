import { describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import CreatorProfileResource from 'src/app/http/resources/CreatorProfileResource'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { profileResourceData } from 'src/app/services/ProfileService'
import { readFileSync } from 'node:fs'

const contract = JSON.parse(readFileSync(
    new URL('../../itta/src/contracts/api/phase-1-profiles.json', import.meta.url),
    'utf8',
)) as Record<string, string[]>

const timestamp = new Date('2026-06-07T10:20:30.000Z')

describe('Phase 1 profile contracts', () => {
    it('keeps private creator aggregates output-only and normalized', () => {
        const data = new CreatorProfileResource({
            id: 'profile-1',
            userId: 'user-1',
            name: 'Tola Ade',
            email: 'tola@example.com',
            specialisms: ['Agbada', 'Kaftan'],
            rating: 4.8,
            reviewCount: 24,
            completedJobs: 18,
            avgTurnaroundDays: 12,
            reliabilityScore: 96,
            followerCount: 40,
            verified: 1,
            onboardingCompletedAt: timestamp,
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(data.specialisms).toEqual(['Agbada', 'Kaftan'])
        expect(data.onboardingCompleted).toBe(true)
        expect(JSON.parse(JSON.stringify(data)).onboardingCompletedAt).toBe(timestamp.toISOString())
        expect(data.rating).toBe(4.8)
    })

    it('redacts private client fields from public profiles', () => {
        const data = new PublicClientProfileResource({
            id: 'profile-1',
            name: 'Amina Okoye',
            email: 'amina@example.com',
            userId: 'user-1',
            location: 'Lagos',
            followerCount: 12,
            onboardingCompletedAt: timestamp,
            createdAt: timestamp,
        }).data()

        expect(Object.keys(data)).toEqual(contract.publicClientProfile)
        expect(data).not.toHaveProperty('email')
        expect(data).not.toHaveProperty('userId')
        expect(data).not.toHaveProperty('onboardingCompletedAt')
    })

    it('redacts private creator fields from public profiles', () => {
        const data = new PublicCreatorProfileResource({
            id: 'profile-1',
            name: 'Tola Ade',
            email: 'tola@example.com',
            userId: 'user-1',
            specialisms: ['Agbada'],
            createdAt: timestamp,
        }).data()

        expect(Object.keys(data)).toEqual(contract.publicCreatorProfile)
        expect(data).not.toHaveProperty('email')
        expect(data).not.toHaveProperty('userId')
        expect(data).not.toHaveProperty('onboardingCompletedAt')
    })

    it('rejects a profile that does not match the canonical user role', () => {
        const user = {
            id: 'user-1',
            name: 'Amina Okoye',
            email: 'amina@example.com',
            role: 'client',
        } as never
        const creatorProfile = new CreatorProfile().fill({
            id: 'profile-1',
            userId: 'user-1',
        })

        expect(() => profileResourceData(user, creatorProfile)).toThrow(
            'Profile does not match account role',
        )
    })

    it('merges canonical user identity into the private role profile', () => {
        const user = {
            id: 'user-1',
            name: 'Amina Okoye',
            email: 'amina@example.com',
            role: 'client',
        } as never

        const profile = new ClientProfile().fill({
            id: 'profile-1',
            userId: 'user-1',
            location: 'Lagos',
            followerCount: 0,
            createdAt: timestamp,
            updatedAt: timestamp,
        })

        expect(profileResourceData(user, profile)).toMatchObject({
            name: 'Amina Okoye',
            email: 'amina@example.com',
            role: 'client',
            location: 'Lagos',
        })
    })
})
