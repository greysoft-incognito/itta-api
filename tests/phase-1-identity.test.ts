import { afterEach, describe, expect, it, vi } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Entitlement } from 'src/app/models/Entitlement'
import { FashionId } from 'src/app/models/FashionId'
import FashionIdResolutionResource from 'src/app/http/resources/FashionIdResolutionResource'
import { Hash } from '@arkstack/common'
import MediaResource from 'src/app/http/resources/MediaResource'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import type { UserRole } from 'src/app/support/roles'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const timestamp = new Date('2026-06-07T10:20:30.000Z')
const createdUserIds = new Set<string>()

async function createAccount(role: UserRole) {
    const password = 'password123'
    const email = `phase-1-${randomUUID()}@example.com`
    const user = await User.transaction(async () => {
        const user = await new User().fill({
            firstName: 'Phase',
            lastName: 'One',
            email,
            password: await Hash.make(password),
            role,
        }).save()

        await user.profile().make().save()

        return user
    })
    const token = (await auth.create(user)).token

    createdUserIds.add(user.id)

    return { user, token, email, password }
}

describe('Phase 1 identity contracts', () => {
    afterEach(async () => {
        vi.restoreAllMocks()

        for (const userId of createdUserIds) {
            const user = await User.query().find(userId)
            await user?.delete()
        }

        createdUserIds.clear()
    })

    it('serializes owned media without leaking storage internals', () => {
        const data = new MediaResource({
            id: 'media-1',
            ownerId: 'user-1',
            disk: 'public',
            objectKey: 'avatars/private-key.webp',
            url: 'https://cdn.example.com/avatar.webp',
            mimeType: 'image/webp',
            byteSize: 2048,
            checksum: 'abc123',
            purpose: 'avatar',
            status: 'ready',
            variants: {},
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(data).not.toHaveProperty('ownerId')
        expect(data).not.toHaveProperty('objectKey')
        expect(data).not.toHaveProperty('disk')
    })

    it('generates Fashion IDs from the model creating event', async () => {
        vi.spyOn(FashionId, 'query').mockImplementation(() => ({
            create: async (attributes: Record<string, unknown>) => {
                return FashionId.hydrate({ id: 'fashion-id-1', ...attributes })
            },
        }) as never)

        const fashionId = await new FashionId().fill({
            resourceType: 'design',
            resourceId: 'design-1',
        }).save()

        expect(fashionId.value).toMatch(/^ITT-D-[A-F0-9]{10}$/)
    })

    it('preserves explicitly assigned Fashion IDs', async () => {
        vi.spyOn(FashionId, 'query').mockImplementation(() => ({
            create: async (attributes: Record<string, unknown>) => {
                return FashionId.hydrate({ id: 'fashion-id-1', ...attributes })
            },
        }) as never)

        const fashionId = await new FashionId().fill({
            value: 'ITT-D-EXPLICIT01',
            resourceType: 'design',
            resourceId: 'design-1',
        }).save()

        expect(fashionId.value).toBe('ITT-D-EXPLICIT01')
    })

    it('serializes a stable Fashion ID resolution discriminator', () => {
        const data = new FashionIdResolutionResource({
            fashionId: 'ITT-D-A1B2C3D4E5',
            type: 'design',
            resolvedResource: { id: 'design-1' },
        }).data()

        expect(data.type).toBe('design')
    })

    it('derives active subscription state from status, expiry, and revocation', async () => {
        const { user } = await createAccount('client')
        const entitlement = await new Entitlement().fill({
            userId: user.id,
            status: 'active',
            plan: 'itta_plus',
            audience: 'client',
            source: 'admin',
            activated_at: new Date(),
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            revokedAt: null,
        }).save()

        expect(entitlement.active).toBe(true)
        await entitlement.delete()
    })

    it('rolls registration back when profile creation fails', async () => {
        const email = `phase-1-rollback-${randomUUID()}@example.com`
        const password = await Hash.make('password123')

        // Registration creates the user and its role profile in one transaction.
        // Drive a real in-transaction failure (a second profile of the same role
        // violates the unique user_id) and assert the user is rolled back with it.
        await expect(User.transaction(async () => {
            const user = await new User().fill({
                firstName: 'Rollback',
                lastName: 'User',
                email,
                role: 'client',
                password,
            }).save()

            await new ClientProfile().fill({ userId: user.id }).save()
            await new ClientProfile().fill({ userId: user.id }).save() // duplicate → throws

            return user
        })).rejects.toThrow()

        expect(await User.query().where({ email }).first()).toBeNull()
    })

    it('allows a user to own both profiles; client stays unique, tailor cardinality is app-enforced', async () => {
        const { user: client } = await createAccount('client')

        // A second client profile is still rejected at the DB (unique user_id).
        await expect(new ClientProfile().fill({ userId: client.id }).save()).rejects.toThrow()

        // The other-role profile is allowed — a User can own both (multi-account).
        await new TailorProfile().fill({ userId: client.id }).save()
        expect(await TailorProfile.query().where({ userId: client.id }).first()).toBeTruthy()

        // Phase 15B relaxed the tailor unique(user_id) so a curator can own many;
        // the DB now permits a second tailor row (the one-per-type cap for
        // non-curators is enforced in ProfilesController — see curator-http).
        await new TailorProfile().fill({ userId: client.id }).save()
        expect((await TailorProfile.query().where({ userId: client.id }).get()).all().length).toBe(2)
    })

    it('persists onboarding and ignores cross-account ownership fields', async () => {
        const { user, token } = await createAccount('client')
        const { user: otherUser } = await createAccount('client')
        const otherProfile = await ClientProfile.query().where({ userId: otherUser.id }).firstOrFail()

        const updateResponse = await apiRequest(app)
            .put('/api/me/profile')
            .auth(token)
            .send({
                userId: otherUser.id,
                location: 'Abuja',
                onboardingCompleted: true,
            })

        expect(updateResponse.status, updateResponse.text).toBe(202)

        const profile = await ClientProfile.query().where({ userId: user.id }).firstOrFail()
        const untouchedOtherProfile = await ClientProfile.query().findOrFail(otherProfile.id)

        expect(profile.location).toBe('Abuja')
        expect(profile.onboardingCompletedAt).toBeInstanceOf(Date)
        expect(untouchedOtherProfile.location).toBe(otherProfile.location)

        await PersonalAccessToken.query().where({ token }).delete()
        const newSessionToken = (await auth.create(user)).token
        const response = await apiRequest(app)
            .get('/api/auth/me')
            .auth(newSessionToken)
            .expect(200)

        expect(response.body.data.profile.onboardingCompleted).toBe(true)
    })

    it('rejects client control of tailor aggregate fields', async () => {
        const { user, token } = await createAccount('tailor')
        const before = await TailorProfile.query().where({ userId: user.id }).firstOrFail()

        const updateResponse = await apiRequest(app)
            .put('/api/me/profile')
            .auth(token)
            .send({
                location: 'Lagos',
                rating: 5,
                reviewCount: 99,
                completedJobs: 99,
                avgTurnaroundDays: 1,
                reliabilityScore: 100,
                followerCount: 99,
                verified: true,
            })

        expect(updateResponse.status, updateResponse.text).toBe(202)

        const after = await TailorProfile.query().findOrFail(before.id)

        expect(after.location).toBe('Lagos')
        expect(after.rating).toBe(before.rating)
        expect(after.reviewCount).toBe(before.reviewCount)
        expect(after.completedJobs).toBe(before.completedJobs)
        expect(after.avgTurnaroundDays).toBe(before.avgTurnaroundDays)
        expect(after.reliabilityScore).toBe(before.reliabilityScore)
        expect(after.followerCount).toBe(before.followerCount)
        expect(after.verified).toBe(before.verified)
    })
})
