import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { OrderLine } from 'src/app/models/OrderLine'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: 'Ord', lastName: role, email: `ord-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return model
}

async function order (buyerId: string, sellerId: string, status: string) {
    const model = await new MarketplaceOrder().fill({
        buyerId, sellerId, total: 8000, subtotal: 8000, shippingFee: 0,
        currency: 'NGN', status, fulfilmentStatus: status === 'paid' ? 'processing' : 'unfulfilled',
    }).save()
    await new OrderLine().fill({
        orderId: model.id, marketListingId: null, listableType: 'Accessory', listableId: randomUUID(),
        name: 'Beaded clutch', quantity: 2, unitPrice: 4000, lineTotal: 8000,
    }).save()

    return model
}

describe('Marketplace order views + fulfilment HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await MarketplaceOrder.query().where({ buyerId: id }).delete()
            await UserNotification.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('lists and shows the buyer their own orders, scoped from others', async () => {
        const buyer = await user('client')
        const seller = await user('creator')
        const stranger = await user('client')
        const made = await order(buyer.id, seller.id, 'paid')
        const buyerToken = (await auth.create(buyer)).token

        const list = await apiRequest(app).get('/api/me/orders').auth(buyerToken)
        expect(list.status).toBe(200)
        expect(list.body.data).toHaveLength(1)
        expect(list.body.data[0].lines[0]).toMatchObject({ quantity: 2, unitPrice: 4000 })

        const detail = await apiRequest(app).get(`/api/me/orders/${made.id}`).auth(buyerToken)
        expect(detail.status).toBe(200)
        expect(detail.body.data.id).toBe(made.id)

        // A different user cannot see it.
        const denied = await apiRequest(app).get(`/api/me/orders/${made.id}`).auth((await auth.create(stranger)).token)
        expect(denied.status).toBe(404)
    })

    it('advances fulfilment paid → shipped → delivered and notifies the buyer', async () => {
        const buyer = await user('client')
        const seller = await user('creator')
        const made = await order(buyer.id, seller.id, 'paid')
        const sellerToken = (await auth.create(seller)).token

        // Seller sees the sale.
        const sales = await apiRequest(app).get('/api/me/sales').auth(sellerToken)
        expect(sales.body.data).toHaveLength(1)

        const shipped = await apiRequest(app).patch(`/api/me/sales/${made.id}/ship`).auth(sellerToken).send({})
        expect(shipped.status).toBe(200)
        expect(shipped.body.data.status).toBe('shipped')
        expect(shipped.body.data.shippedAt).toBeTruthy()

        const delivered = await apiRequest(app).patch(`/api/me/sales/${made.id}/deliver`).auth(sellerToken).send({})
        expect(delivered.status).toBe(200)
        expect(delivered.body.data.status).toBe('delivered')
        expect(delivered.body.data.deliveredAt).toBeTruthy()

        const notes = await UserNotification.query().where({ userId: buyer.id }).get()
        const types = notes.all().map(n => n.getAttribute('type'))
        expect(types).toContain('order-shipped')
        expect(types).toContain('order-delivered')
    })

    it('rejects fulfilment by a non-seller and out-of-order transitions', async () => {
        const buyer = await user('client')
        const seller = await user('creator')
        const made = await order(buyer.id, seller.id, 'paid')

        // Buyer cannot ship their own order.
        const byBuyer = await apiRequest(app).patch(`/api/me/sales/${made.id}/ship`).auth((await auth.create(buyer)).token).send({})
        expect(byBuyer.status).toBe(404)

        // Cannot deliver before shipping.
        const earlyDeliver = await apiRequest(app).patch(`/api/me/sales/${made.id}/deliver`).auth((await auth.create(seller)).token).send({})
        expect(earlyDeliver.status).toBe(422)
    })
})
