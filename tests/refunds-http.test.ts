import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { PaystackStub, clearPaystack, stubPaystack } from './setup/paystack'

import { Hash } from '@arkstack/common'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { PaymentTransaction } from 'src/app/models/PaymentTransaction'
import { Refund } from 'src/app/models/Refund'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createHmac, randomUUID } from 'node:crypto'

const SECRET = 'sk_test_itta_refunds'
const userIds: string[] = []
const orderIds: string[] = []

async function makeUser (role: 'client' | 'creator' | 'admin') {
    const model = await new User().fill({
        firstName: 'Ref', lastName: role, email: `ref-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function paidOrder (buyerId: string, sellerId: string, total = 5000, status = 'paid') {
    const order = await new MarketplaceOrder().fill({
        buyerId, sellerId, total, subtotal: total, shippingFee: 0,
        currency: 'NGN', status, fulfilmentStatus: status === 'paid' ? 'processing' : 'unfulfilled',
        paidAt: status === 'paid' ? new Date().toISOString() : null,
    }).save()
    orderIds.push(order.id)
    const reference = `itta_${order.id}_${randomUUID().slice(0, 8)}`
    await new PaymentTransaction().fill({
        orderId: order.id, provider: 'paystack', reference,
        status: status === 'paid' ? 'success' : 'pending', amount: total, currency: 'NGN',
    }).save()

    return { order, reference }
}

function mockRefundCall (status = 'pending'): PaystackStub {
    const stub = stubPaystack()
    stub.refund.create.mockResolvedValue({ status: true, data: { status, id: 778899, amount: 500000 } })

    return stub
}

function signedRefundWebhook (reference: string, event = 'refund.processed', status = 'processed') {
    const raw = JSON.stringify({ event, data: { transaction_reference: reference, status } })
    const signature = createHmac('sha512', SECRET).update(raw).digest('hex')

    return { raw, signature }
}

describe('Refunds + reconciliation HTTP', () => {
    beforeAll(() => {
        process.env.PAYSTACK_SECRET_KEY = SECRET
    })

    afterEach(async () => {
        vi.restoreAllMocks()
        clearPaystack()
        for (const id of orderIds) {
            await Refund.query().where({ orderId: id }).delete()
            await PaymentTransaction.query().where({ orderId: id }).delete()
            await MarketplaceOrder.query().where({ id }).delete()
        }
        for (const id of userIds) {
            await UserNotification.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        orderIds.length = userIds.length = 0
    })

    it('issues a refund, is idempotent, and notifies the buyer', async () => {
        const stub = mockRefundCall('pending')
        const buyer = await makeUser('client')
        const seller = await makeUser('creator')
        const admin = await makeUser('admin')
        const { order } = await paidOrder(buyer.model.id, seller.model.id)

        const res = await apiRequest(app).post(`/api/admin/marketplace-orders/${order.id}/refund`).auth(admin.token)
            .send({ reason: 'Item out of stock' })
        expect(res.status, res.text).toBe(201)
        expect(res.body.data).toMatchObject({ orderId: order.id, status: 'pending', amount: 5000 })

        // Paystack refund was called once for the order's transaction.
        expect(stub.refund.create).toHaveBeenCalledTimes(1)
        // the order flips to refunded
        const refreshed = await MarketplaceOrder.query().findOrFail(order.id)
        expect(refreshed.status).toBe('refunded')
        // the buyer is notified
        const notes = (await UserNotification.query().where({ userId: buyer.model.id, type: 'order-refund' }).get()).all()
        expect(notes).toHaveLength(1)

        // a second issue is idempotent — no duplicate refund row
        const again = await apiRequest(app).post(`/api/admin/marketplace-orders/${order.id}/refund`).auth(admin.token).send({})
        expect([200, 201]).toContain(again.status)
        const count = Number(await Refund.query().where({ orderId: order.id }).count())
        expect(count).toBe(1)
    })

    it('rejects refunding an unpaid order', async () => {
        const buyer = await makeUser('client')
        const seller = await makeUser('creator')
        const admin = await makeUser('admin')
        const { order } = await paidOrder(buyer.model.id, seller.model.id, 5000, 'pending_payment')

        const res = await apiRequest(app).post(`/api/admin/marketplace-orders/${order.id}/refund`).auth(admin.token).send({})
        expect(res.status).toBe(422)
    })

    it('reconciles, then the refund webhook finalises the refund', async () => {
        mockRefundCall('pending')
        const buyer = await makeUser('client')
        const seller = await makeUser('creator')
        const admin = await makeUser('admin')
        const { order, reference } = await paidOrder(buyer.model.id, seller.model.id)

        await apiRequest(app).post(`/api/admin/marketplace-orders/${order.id}/refund`).auth(admin.token).send({})

        // while pending, the order shows up as a reconciliation discrepancy
        const before = await apiRequest(app).get('/api/admin/payments/reconciliation').auth(admin.token)
        expect(before.status, before.text).toBe(200)
        expect(before.body.data.discrepancies.some((d: { orderId: string }) => d.orderId === order.id)).toBe(true)

        // Paystack confirms the refund processed → finalised idempotently
        const hook = signedRefundWebhook(reference)
        const wh = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', hook.signature).send(hook.raw)
        expect(wh.status, wh.text).toBe(200)

        const refund = await Refund.query().where({ orderId: order.id }).firstOrFail()
        expect(refund.status).toBe('processed')

        // no longer a discrepancy
        const after = await apiRequest(app).get('/api/admin/payments/reconciliation').auth(admin.token)
        expect(after.body.data.discrepancies.some((d: { orderId: string }) => d.orderId === order.id)).toBe(false)
    })

    it('gates the admin refund routes', async () => {
        const buyer = await makeUser('client')
        const seller = await makeUser('creator')
        const { order } = await paidOrder(buyer.model.id, seller.model.id)

        expect((await apiRequest(app).post(`/api/admin/marketplace-orders/${order.id}/refund`).auth(buyer.token).send({})).status).toBe(403)
        expect((await apiRequest(app).get('/api/admin/refunds').auth(buyer.token)).status).toBe(403)
        expect((await apiRequest(app).get('/api/admin/payments/reconciliation').auth(buyer.token)).status).toBe(403)
    })
})
