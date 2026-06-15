import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { OrderLine } from 'src/app/models/OrderLine'
import { PaymentTransaction } from 'src/app/models/PaymentTransaction'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createHmac } from 'node:crypto'
import { randomUUID } from 'node:crypto'

const SECRET = 'sk_test_itta'

const userIds: string[] = []
const listingIds: string[] = []
const detailIds: string[] = []

async function user (role: 'client' | 'creator') {
    const { User } = await import('src/app/models/User')
    const model = await new User().fill({
        firstName: 'Pay', lastName: role, email: `pay-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return model
}

async function listing (sellerId: string, stock: number) {
    const detail = await new Accessory().fill({ name: `acc-${randomUUID()}`, price: 5000, stock } as never).save()
    detailIds.push(detail.id)
    const model = await new MarketListing().fill({
        userId: sellerId, kind: 'accessory', listableType: 'Accessory', listableId: detail.id,
        name: detail.getAttribute('name'), price: 5000, soldCount: 0,
    }).save()
    listingIds.push(model.id)

    return { listing: model, detail }
}

/** Create a pending-payment order with a single line and a pending transaction. */
async function pendingOrder (buyerId: string, sellerId: string, list: MarketListing, quantity: number) {
    const total = 5000 * quantity
    const order = await new MarketplaceOrder().fill({
        buyerId, sellerId, total, subtotal: total, shippingFee: 0,
        currency: 'NGN', status: 'pending_payment', fulfilmentStatus: 'unfulfilled',
    }).save()
    await new OrderLine().fill({
        orderId: order.id, marketListingId: list.id, listableType: list.listableType,
        listableId: list.listableId, name: list.name, quantity, unitPrice: 5000, lineTotal: total,
    }).save()
    const reference = `itta_${order.id}_${randomUUID().slice(0, 8)}`
    await new PaymentTransaction().fill({
        orderId: order.id, provider: 'paystack', reference, status: 'pending', amount: total, currency: 'NGN',
    }).save()

    return { order, reference }
}

function signedWebhook (reference: string) {
    const raw = JSON.stringify({ event: 'charge.success', data: { reference, status: 'success' } })
    const signature = createHmac('sha512', SECRET).update(raw).digest('hex')

    return { raw, signature }
}

describe('Paystack payments HTTP', () => {
    beforeAll(() => {
        process.env.PAYSTACK_SECRET_KEY = SECRET
    })

    afterEach(async () => {
        vi.restoreAllMocks()
        const { User } = await import('src/app/models/User')
        for (const id of userIds) await MarketplaceOrder.query().where({ buyerId: id }).delete()
        for (const id of listingIds) await MarketListing.query().where({ id }).delete()
        for (const id of detailIds) await Accessory.query().where({ id }).delete()
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = listingIds.length = detailIds.length = 0
    })

    it('initializes a Paystack transaction for the buyer', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
            ok: true,
            json: async () => ({
                status: true,
                data: { authorization_url: 'https://paystack.test/pay/abc', access_code: 'ac_123', reference: 'ref_xyz' },
            }),
        } as Response)

        const buyer = await user('client')
        const seller = await user('creator')
        const { listing: list } = await listing(seller.id, 5)
        const { order } = await pendingOrder(buyer.id, seller.id, list, 2)
        const token = (await auth.create(buyer)).token

        const res = await apiRequest(app).post(`/api/marketplace-orders/${order.id}/pay`).auth(token).send({})
        expect([200, 201]).toContain(res.status)
        expect(res.body.data.authorizationUrl).toBe('https://paystack.test/pay/abc')

        // Paystack received the order total in kobo (5000 × 2 × 100).
        const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
        expect(sent.amount).toBe(1_000_000)

        const tx = await PaymentTransaction.query().where({ orderId: order.id }).first()
        expect(tx?.status).toBe('pending')
    })

    it('fulfils the order on a signed webhook, exactly once', async () => {
        const buyer = await user('client')
        const seller = await user('creator')
        const { listing: list, detail } = await listing(seller.id, 5)
        const { order, reference } = await pendingOrder(buyer.id, seller.id, list, 2)

        const { raw, signature } = signedWebhook(reference)
        const res = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', signature).send(raw)
        expect(res.status).toBe(200)

        const paid = await MarketplaceOrder.query().find(order.id)
        expect(paid?.status).toBe('paid')
        expect(paid?.paymentReference).toBe(reference)
        expect(paid?.fulfilmentStatus).toBe('processing')

        const afterFirst = await Accessory.query().find(detail.id)
        expect(afterFirst?.getAttribute('stock')).toBe(3) // 5 − 2
        expect(afterFirst?.getAttribute('soldCount')).toBe(2)

        // Replay the same webhook — idempotent, no second decrement.
        const replay = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', signature).send(raw)
        expect(replay.status).toBe(200)
        const afterReplay = await Accessory.query().find(detail.id)
        expect(afterReplay?.getAttribute('stock')).toBe(3)
        expect(afterReplay?.getAttribute('soldCount')).toBe(2)
    })

    it('rejects a webhook with an invalid signature', async () => {
        const buyer = await user('client')
        const seller = await user('creator')
        const { listing: list } = await listing(seller.id, 5)
        const { order, reference } = await pendingOrder(buyer.id, seller.id, list, 1)

        const raw = JSON.stringify({ event: 'charge.success', data: { reference, status: 'success' } })
        const res = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', 'deadbeef').send(raw)
        expect(res.status).toBe(401)

        const still = await MarketplaceOrder.query().find(order.id)
        expect(still?.status).toBe('pending_payment')
    })
})
