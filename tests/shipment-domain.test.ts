// Boots the database adapter (and the rest of the container) for direct model use.
import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { FashionId } from 'src/app/models/FashionId'
import { Rider } from 'src/app/models/Rider'
import { Shipment } from 'src/app/models/Shipment'
import { ShipmentEvent } from 'src/app/models/ShipmentEvent'
import { User } from 'src/app/models/User'
import { Hash } from '@arkstack/common'
import { randomUUID } from 'node:crypto'

void app

const shipmentIds: string[] = []
const riderIds: string[] = []
const userIds: string[] = []

function party (role: 'client' | 'tailor' | 'seller') {
    return {
        role,
        id: randomUUID(),
        name: `${role} party`,
        phone: '+2348000000000',
        // Nigerian addresses are frequently descriptive — coordinates must stay optional.
        address: null,
        directions: 'Blue gate opposite the mosque',
    }
}

async function shipment (attrs: Record<string, unknown> = {}) {
    const record = await new Shipment().fill({
        leg: 'garment-to-client',
        provider: 'itta-rider',
        status: 'draft',
        orderId: randomUUID(),
        itemSummary: 'One agbada, wrapped',
        pickup: party('tailor'),
        dropoff: party('client'),
        riderFee: 1220,
        platformFee: 244,
        city: 'Lagos',
        ...attrs,
    }).save()
    shipmentIds.push(record.id)

    return record
}

describe('Shipment domain (P18A)', () => {
    afterEach(async () => {
        for (const id of shipmentIds) {
            await ShipmentEvent.query().where({ shipmentId: id }).delete()
            await FashionId.query().where({ resourceType: 'Shipment', resourceId: id }).delete()
            await Shipment.query().where({ id }).delete()
        }
        for (const id of riderIds) await Rider.query().where({ id }).delete()
        for (const id of userIds) await User.query().where({ id }).delete()
        shipmentIds.length = riderIds.length = userIds.length = 0
    })

    it('mints a canonical ITT-S Fashion ID through the morph trait', async () => {
        const record = await shipment()
        await record.load('fashionId')

        const minted = record.getAttribute('fashionId') as FashionId
        expect(minted, 'shipment should allocate a fashion id on create').toBeTruthy()
        expect(minted.value).toMatch(/^ITT-S-[0-9A-F]+$/)
        // Allocation goes through the shared fashion_ids table, not a denormalised
        // column — that is what keeps it canonical with designs/catalogs.
        expect(minted.resourceType).toBe('Shipment')
        expect(minted.resourceId).toBe(record.id)
    })

    it('enforces the lifecycle as a declarative state machine', async () => {
        const draft = await shipment()

        expect(draft.canTransitionTo('unassigned')).toBe(true)
        expect(draft.canTransitionTo('cancelled')).toBe(true)
        // A draft has never been offered, so nothing can have collected it.
        expect(draft.canTransitionTo('picked-up')).toBe(false)
        expect(draft.canTransitionTo('delivered')).toBe(false)
        expect(draft.isTerminal()).toBe(false)

        const assigned = await shipment({ status: 'assigned' })
        expect(assigned.canTransitionTo('picked-up')).toBe(true)
        // Ops can bounce a run back to the pool when a rider goes dark.
        expect(assigned.canTransitionTo('unassigned')).toBe(true)

        const delivered = await shipment({ status: 'delivered' })
        expect(delivered.isTerminal()).toBe(true)
        expect(delivered.canTransitionTo('in-transit')).toBe(false)
        expect(delivered.canTransitionTo('failed')).toBe(false)
    })

    it('requires handover proof on both rental legs only', async () => {
        expect((await shipment({ leg: 'rental-out', orderId: null, rentalId: randomUUID() })).proofRequired()).toBe(true)
        expect((await shipment({ leg: 'rental-return', orderId: null, rentalId: randomUUID() })).proofRequired()).toBe(true)
        expect((await shipment({ leg: 'garment-to-client' })).proofRequired()).toBe(false)
        expect((await shipment({ leg: 'fabric-to-tailor' })).proofRequired()).toBe(false)
    })

    it('treats the rider fee as a component of what the customer pays', async () => {
        const record = await shipment({ riderFee: 1220, platformFee: 244 })

        expect(record.riderFee).toBe(1220)
        expect(record.platformFee).toBe(244)
        expect(record.shippingFee()).toBe(1464)
    })

    it('persists an append-only event trail so delivered is never derived', async () => {
        const record = await shipment({ status: 'assigned' })

        for (const [status, byRole] of [['assigned', 'rider'], ['picked-up', 'rider'], ['delivered', 'rider']] as const) {
            await new ShipmentEvent().fill({
                shipmentId: record.id,
                status,
                at: new Date().toISOString(),
                byRole,
                byName: 'Rider One',
            }).save()
        }

        const trail = (await ShipmentEvent.query().where({ shipmentId: record.id }).orderBy({ createdAt: 'asc' }).get()).all()
        expect(trail).toHaveLength(3)
        expect(trail.map(e => e.status)).toEqual(['assigned', 'picked-up', 'delivered'])
        expect(trail[0].byRole).toBe('rider')
    })

    it('gates rider offers on active + online + not already carrying a run', async () => {
        const user = await new User().fill({
            firstName: 'Rider', lastName: 'One',
            email: `rider-${randomUUID()}@example.com`,
            password: await Hash.make('password123'),
            role: 'client',
        }).save()
        userIds.push(user.id)

        const rider = await new Rider().fill({
            userId: user.id, vehicle: 'bike', city: 'Lagos', online: false, active: true,
        }).save()
        riderIds.push(rider.id)

        expect(rider.isAvailable(), 'offline riders receive no offers').toBe(false)

        await rider.fill({ online: true }).save()
        expect(rider.isAvailable()).toBe(true)

        // v1 rule: one live run per rider, so a held run removes them from the pool.
        await rider.fill({ activeShipmentId: (await shipment()).id }).save()
        expect(rider.isAvailable()).toBe(false)

        await rider.fill({ activeShipmentId: null, active: false }).save()
        expect(rider.isAvailable(), 'deactivated riders receive no offers').toBe(false)
    })
})
