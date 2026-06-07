import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

import ActivityResource from 'src/app/http/resources/ActivityResource'
import AuthUserDataResource from 'src/app/http/resources/AuthUserDataResource'
import BidResource from 'src/app/http/resources/BidResource'
import ClientProfileResource from 'src/app/http/resources/ClientProfileResource'
import CreatorProfileResource from 'src/app/http/resources/CreatorProfileResource'
import DesignResource from 'src/app/http/resources/DesignResource'
import FabricResource from 'src/app/http/resources/FabricResource'
import JobResource from 'src/app/http/resources/JobResource'
import MeasurementResource from 'src/app/http/resources/MeasurementResource'
import NotificationResource from 'src/app/http/resources/NotificationResource'
import SewRequestResource from 'src/app/http/resources/SewRequestResource'

const contract = JSON.parse(readFileSync(
    new URL('../../itta/src/contracts/api/phase-0.json', import.meta.url),
    'utf8',
)) as Record<string, string[]>

const timestamp = new Date('2026-06-07T10:20:30.000Z')

function expectContract (name: string, data: Record<string, unknown>) {
    const serialized = JSON.parse(JSON.stringify(data))

    expect(Object.keys(serialized)).toEqual(contract[name])
    expect(serialized.createdAt).toBe(timestamp.toISOString())
    expect(serialized.updatedAt).toBe(timestamp.toISOString())
}

describe('Phase 0 resource contracts', () => {
    it('locks authenticated user fields and timestamp/null normalization', () => {
        const data = new AuthUserDataResource({
            id: 'user-1',
            name: 'Amina Okoye',
            firstName: 'Amina',
            lastName: 'Okoye',
            email: 'amina@example.com',
            phone: undefined,
            role: 'client',
            emailVerifiedAt: null,
            phoneVerifiedAt: timestamp,
            createdAt: timestamp,
            updatedAt: timestamp,
            password: 'must-not-leak',
        }).data()

        expectContract('authUser', data)
        expect(data.phone).toBeNull()
        expect(JSON.parse(JSON.stringify(data)).phoneVerifiedAt).toBe(timestamp.toISOString())
        expect(data).not.toHaveProperty('password')
    })

    it.each([
        ['activity', ActivityResource, {
            id: 'activity-1',
            userId: 'user-1',
            type: 'request',
            title: 'Request created',
            meta: { requestId: 'request-1' },
            createdAt: timestamp,
            updatedAt: timestamp,
            internal: 'must-not-leak',
        }],
        ['bid', BidResource, {
            id: 'bid-1',
            requestId: 'request-1',
            creatorId: 'creator-1',
            creatorName: 'Tola',
            amount: 25000,
            durationDays: 7,
            viewedByClient: 1,
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['clientProfile', ClientProfileResource, {
            id: 'client-1',
            userId: 'user-1',
            name: 'Amina',
            email: 'amina@example.com',
            location: 'Lagos',
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['creatorProfile', CreatorProfileResource, {
            id: 'creator-1',
            userId: 'user-2',
            name: 'Tola',
            email: 'tola@example.com',
            location: 'Lagos',
            specialisms: ['Agbada'],
            verified: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['design', DesignResource, {
            id: 'design-1',
            userId: 'user-1',
            title: 'Agbada',
            price: 50000,
            sizes: ['M', 'L'],
            images: null,
            liked: true,
            likesCount: 4,
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['fabric', FabricResource, {
            id: 'fabric-1',
            userId: 'user-1',
            name: 'Aso Oke',
            tag: 'ITT-F-0001',
            tags: ['woven'],
            liked: false,
            likesCount: 2,
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['job', JobResource, {
            id: 'job-1',
            title: 'Wedding outfit',
            status: 'active',
            progressUpdates: [{ progress: 20 }],
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['measurement', MeasurementResource, {
            id: 'measurement-1',
            userId: 'user-1',
            label: 'Default',
            values: { chest: 42 },
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['notification', NotificationResource, {
            id: 'notification-1',
            userId: 'user-1',
            title: 'Bid received',
            description: 'A creator submitted a bid.',
            readAt: timestamp,
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
        ['sewRequest', SewRequestResource, {
            id: 'request-1',
            userId: 'user-1',
            title: 'Wedding outfit',
            images: ['https://example.com/request.jpg'],
            attachedDesignIds: null,
            status: 'open',
            createdAt: timestamp,
            updatedAt: timestamp,
        }],
    ] as const)('matches the frontend %s fixture', (name, ResourceClass, resource) => {
        const data = new ResourceClass(resource).data()

        expectContract(name, data)
    })

    it('normalizes JSON, booleans, and missing optional values', () => {
        const creator = new CreatorProfileResource({
            id: 'creator-1',
            userId: 'user-2',
            name: 'Tola',
            email: 'tola@example.com',
            location: 'Lagos',
            specialisms: ['Agbada'],
            verified: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()
        const design = new DesignResource({
            id: 'design-1',
            userId: 'user-1',
            title: 'Agbada',
            price: 50000,
            sizes: [],
            liked: '1',
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(creator.specialisms).toEqual(['Agbada'])
        expect(creator.verified).toBe(false)
        expect(creator.avatarUrl).toBeNull()
        expect(design.sizes).toEqual([])
        expect(design.images).toEqual([])
        expect(design.isBookmarked).toBe(true)
    })
})
