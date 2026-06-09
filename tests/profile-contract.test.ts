import { describe, expect, it } from 'vitest'

import CreatorProfileResource from 'src/app/http/resources/CreatorProfileResource'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'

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

        expect(data).not.toHaveProperty('email')
        expect(data).not.toHaveProperty('userId')
        expect(data).not.toHaveProperty('onboardingCompletedAt')
    })
})
