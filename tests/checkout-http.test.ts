import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Address } from 'src/app/models/Address'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const listingIds: string[] = []

async function user (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: 'Shop', lastName: role, email: `shop-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return model
}

async function listing (sellerId: string, kind: 'ready-made' | 'accessory', price: number, stock: number | null) {
    const Detail = kind === 'ready-made' ? ReadyMadeProduct : Accessory
    const detail = await new Detail().fill({ name: `${kind}-${randomUUID()}`, price, stock } as never).save()
    const model = await new MarketListing().fill({
        userId: sellerId, kind, listableType: kind === 'ready-made' ? 'ReadyMadeProduct' : 'Accessory',
        listableId: detail.id, name: detail.getAttribute('name'), price, soldCount: 0,
    }).save()
    listingIds.push(model.id)

    return { listingId: model.id, detailId: detail.id, Detail }
}

describe('Marketplace checkout HTTP', () => {
    afterEach(async () => {
        for (const id of listingIds) {
            const l = await MarketListing.query().find(id)
            if (!l) continue
            await ReadyMadeProduct.query().where({ id: l.listableId }).delete()
            await Accessory.query().where({ id: l.listableId }).delete()
            await l.delete()
        }
        for (const id of userIds) {
            await MarketplaceOrder.query().where({ buyerId: id }).delete()
            await Address.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        listingIds.length = userIds.length = 0
    })

    it('creates one order per seller with lines and validates stock + address', async () => {
        const buyer = await user('client')
        const sellerA = await user('creator')
        const sellerB = await user('creator')
        const token = (await auth.create(buyer)).token

        const a = await listing(sellerA.id, 'ready-made', 5000, 5)
        const b = await listing(sellerB.id, 'accessory', 3000, null) // unlimited

        const address = await new Address().fill({ userId: buyer.id, line1: '1 Marina', city: 'Lagos', state: 'Lagos', isDefault: true }).save()

        // missing address → 422
        const noAddr = await apiRequest(app).post('/api/checkout').auth(token).send({ items: [{ listingId: a.listingId, quantity: 2 }] })
        expect(noAddr.status).toBe(422)

        // over stock → 422
        const overStock = await apiRequest(app).post('/api/checkout').auth(token)
            .send({ addressId: address.id, items: [{ listingId: a.listingId, quantity: 9 }] })
        expect(overStock.status).toBe(422)

        // valid multi-seller cart → two orders
        const checkout = await apiRequest(app).post('/api/checkout').auth(token).send({
            addressId: address.id,
            items: [{ listingId: a.listingId, quantity: 2 }, { listingId: b.listingId, quantity: 1 }],
        })
        expect([200, 201]).toContain(checkout.status)
        const orders = checkout.body.data.orders
        expect(orders).toHaveLength(2)

        const orderA = orders.find((o: { sellerId: string }) => o.sellerId === sellerA.id)
        expect(orderA.status).toBe('pending_payment')
        expect(orderA.total).toBe(10000) // 5000 x 2
        expect(orderA.lines).toHaveLength(1)
        expect(orderA.lines[0]).toMatchObject({ quantity: 2, unitPrice: 5000, lineTotal: 10000 })

        const orderB = orders.find((o: { sellerId: string }) => o.sellerId === sellerB.id)
        expect(orderB.total).toBe(3000)
    })

    it('accepts fabric ship-to-creator without a buyer address', async () => {
        const { CreatorProfile } = await import('src/app/models/CreatorProfile')
        const buyer = await user('client')
        const seller = await user('creator')
        const dest = await user('creator')
        const destProfile = await new CreatorProfile().fill({ userId: dest.id, specialisms: [], rating: 0 }).save()
        const token = (await auth.create(buyer)).token
        const item = await listing(seller.id, 'accessory', 4000, null)

        const checkout = await apiRequest(app).post('/api/checkout').auth(token).send({
            shipToCreatorId: destProfile.id,
            items: [{ listingId: item.listingId, quantity: 1 }],
        })
        expect([200, 201]).toContain(checkout.status)
        expect(checkout.body.data.orders[0].shipToCreatorId).toBe(destProfile.id)

        await CreatorProfile.query().where({ id: destProfile.id }).delete()
    })
})
