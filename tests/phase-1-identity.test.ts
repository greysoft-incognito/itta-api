import { afterEach, describe, expect, it, vi } from 'vitest'

import { Entitlement } from 'src/app/models/Entitlement'
import { FashionId } from 'src/app/models/FashionId'
import FashionIdResolutionResource from 'src/app/http/resources/FashionIdResolutionResource'
import MediaResource from 'src/app/http/resources/MediaResource'
import { User } from 'src/app/models/User'

const timestamp = new Date('2026-06-07T10:20:30.000Z')

describe('Phase 1 identity contracts', () => {
    afterEach(() => {
        vi.restoreAllMocks()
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
        const user = (await User.query().first()) ?? await User.query().create({
            firstName: 'Amina',
            password: 'password',
            email: `amina${Math.random() * 10}@example.com`,
            role: 'client',
        })
        const entitlement = await new Entitlement().fill({
            userId: user!.id,
            status: 'active',
            plan: 'itta_plus',
            audience: 'client',
            source: 'admin',
            activated_at: new Date(),
            expiresAt: new Date('2026-07-01T00:00:00.000Z'),
            revokedAt: null,
        }).save()

        expect(entitlement.active).toBe(true)
        await entitlement.delete()
        await user.delete()
    })
})
