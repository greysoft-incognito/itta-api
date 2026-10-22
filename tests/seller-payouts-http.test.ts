import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'
import { createHmac, randomUUID } from 'node:crypto'

import { Hash } from '@arkstack/common'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { SellerPayout } from 'src/app/models/SellerPayout'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { OrderLine } from 'src/app/models/OrderLine'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { verifyKyc } from './helpers/kyc'

const SECRET = 'sk_test_payouts'
const userIds: string[] = []

async function seller() {
  const model = await new User()
    .fill({
      firstName: 'Pay',
      lastName: 'Out',
      email: `po-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'seller',
    })
    .save()

  userIds.push(model.id)
  await new SellerProfile().fill({ userId: model.id, businessName: 'Payout Stores' }).save()

  await verifyKyc(model.id)

  return { model, token: (await auth.create(model)).token }
}

async function deliveredOrder(buyerId: string, sellerId: string, subtotal: number) {
  return new MarketplaceOrder()
    .fill({
      buyerId,
      sellerId,
      subtotal,
      total: subtotal,
      shippingFee: 0,
      currency: 'NGN',
      status: 'delivered',
      fulfilmentStatus: 'delivered',
      paidAt: new Date().toISOString(),
      deliveredAt: new Date().toISOString(),
    })
    .save()
}

function signedTransferWebhook(reference: string, event = 'transfer.success') {
  const raw = JSON.stringify({
    event,
    data: { reference, transfer_code: 'TRF_test123', status: 'success' },
  })
  const signature = createHmac('sha512', SECRET).update(raw).digest('hex')

  return { raw, signature }
}

describe('Seller payouts HTTP', () => {
  beforeAll(() => {
    process.env.PAYSTACK_SECRET_KEY = SECRET
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    clearPaystack()
    for (const id of userIds) {
      await SellerPayout.query().where({ sellerId: id }).delete()
      for (const order of (await MarketplaceOrder.query().where({ sellerId: id }).get()).all()) {
        await OrderLine.query().where({ orderId: order.id }).delete()
      }
      await MarketplaceOrder.query().where({ sellerId: id }).delete()
      await MarketplaceOrder.query().where({ buyerId: id }).delete()
      await SellerProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('accrues balance net of the Free plan’s 12% marketplace commission, runs a payout, and settles it via webhook', async () => {
    stubPaystack()
    const { model: sellerUser, token } = await seller()
    const buyer = await new User()
      .fill({
        firstName: 'Buy',
        lastName: 'Er',
        email: `b-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(buyer.id)
    await deliveredOrder(buyer.id, sellerUser.id, 100000)

    // Balance = 100000 − 12% = 88000 available.
    const balance = await apiRequest(app).get('/api/me/seller/balance').auth(token)

    expect(balance.status, balance.text).toBe(200)
    expect(balance.body.data).toMatchObject({
      available: 88000,
      lifetime: 88000,
      pendingClearance: 0,
    })

    // Cannot pay out before a payout account is set.
    const tooEarly = await apiRequest(app)
      .post('/api/me/seller/payouts')
      .auth(token)
      .send({ amount: 50000 })

    expect(tooEarly.status).toBe(422)

    // Set the payout account (creates the Paystack recipient).
    const account = await apiRequest(app)
      .post('/api/me/seller/payout-account')
      .auth(token)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'Payout Stores' })

    expect([200, 201], account.text).toContain(account.status)
    expect(account.body.data.recipientSet).toBe(true)

    // Over-withdraw is rejected.
    const tooMuch = await apiRequest(app)
      .post('/api/me/seller/payouts')
      .auth(token)
      .send({ amount: 95000 })

    expect(tooMuch.status).toBe(422)

    // Request a valid payout → pending (transfer stub returns pending).
    const requested = await apiRequest(app)
      .post('/api/me/seller/payouts')
      .auth(token)
      .send({ amount: 50000 })

    expect(requested.status, requested.text).toBe(201)
    expect(requested.body.data).toMatchObject({ amount: 50000, status: 'pending' })
    const payoutId = requested.body.data.id

    // The pending payout reserves balance: available drops to 38000.
    const after = await apiRequest(app).get('/api/me/seller/balance').auth(token)

    expect(after.body.data.available).toBe(38000)

    // transfer.success webhook settles it.
    const hook = signedTransferWebhook('payout_ref_test')
    const wh = await apiRequest(app)
      .post('/api/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', hook.signature)
      .send(hook.raw)

    expect(wh.status).toBe(200)

    const settled = await SellerPayout.query().find(payoutId)

    expect(settled?.getAttribute('status')).toBe('paid')

    // It shows in the withdrawal history.
    const history = await apiRequest(app).get('/api/me/seller/payouts').auth(token)

    expect(
      history.body.data.some(
        (p: { id: string; status: string }) => p.id === payoutId && p.status === 'paid',
      ),
    ).toBe(true)
  })

  it('charges fabric lines at the fabric rate and the rest at the marketplace rate', async () => {
    stubPaystack()
    const { model: sellerUser, token } = await seller()
    const buyer = await new User()
      .fill({
        firstName: 'Buy',
        lastName: 'Two',
        email: `b2-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(buyer.id)
    const order = await deliveredOrder(buyer.id, sellerUser.id, 100000)

    for (const [listableType, lineTotal] of [
      ['Fabric', 60000],
      ['ReadyMadeProduct', 40000],
    ] as const) {
      await new OrderLine()
        .fill({
          orderId: order.id,
          listableType,
          listableId: randomUUID(),
          name: listableType,
          quantity: 1,
          unitPrice: lineTotal,
          lineTotal,
        })
        .save()
    }

    // Fabric 10% of 60000 = 6000; ready-to-wear 12% of 40000 = 4800 → nets 89200.
    const balance = await apiRequest(app).get('/api/me/seller/balance').auth(token)

    expect(balance.body.data.lifetime).toBe(89200)
  })
})
