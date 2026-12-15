import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { SewOrderPayments } from 'src/app/support/sew-order-payments'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createHmac, randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const SECRET = 'sk_test_sew_order_secret'
const HOUR_MS = 60 * 60 * 1000
const userIds: string[] = []

async function user(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Bisi' : 'Kemi',
      lastName: `${role} ${randomUUID().slice(0, 8)}`,
      email: `sop-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile()
          .fill({ userId: model.id, specialisms: [], rating: 0, reviewCount: 0 })
          .save()
      : await new ClientProfile().fill({ userId: model.id }).save()

  await verifyKyc(model.id)

  return { model, profileId: profile.id, token: (await auth.create(model)).token }
}

/** A direct request from a new client to a new tailor, accepted by the tailor. */
async function acceptedOrder(
  budget: Record<string, unknown>,
  accept: Record<string, unknown> = {},
) {
  const client = await user('client')
  const tailor = await user('tailor')
  const created = await apiRequest(app)
    .post('/api/sew-requests')
    .auth(client.token)
    .send({
      providerId: tailor.profileId,
      designReference: { kind: 'description', description: 'Senator suit' },
      fabricHandling: 'provider-sources',
      budget,
    })

  expect(created.status, created.text).toBe(201)

  const accepted = await apiRequest(app)
    .patch(`/api/tailor/inbox/${created.body.data.id}/accept`)
    .auth(tailor.token)
    .send(accept)

  expect(accepted.status, accepted.text).toBe(200)

  const request = await DirectSewRequest.query().find(created.body.data.id)
  const order = await Job.query().findOrFail(String(request!.orderId))

  return { client, tailor, order }
}

function signedWebhook(reference: string, amount: number) {
  const raw = JSON.stringify({
    event: 'charge.success',
    data: { reference, status: 'success', amount, currency: 'NGN' },
  })

  return { raw, signature: createHmac('sha512', SECRET).update(raw).digest('hex') }
}

describe('Sew order payments HTTP', () => {
  beforeAll(() => {
    process.env.PAYSTACK_SECRET_KEY = SECRET
  })

  afterEach(async () => {
    clearPaystack()
    for (const id of userIds) {
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('holds an accepted order until the client pays, then starts it', async () => {
    const stub = stubPaystack()
    const { client, tailor, order } = await acceptedOrder({ kind: 'fixed', amount: 45000 })

    expect(order.status).toBe('pending_payment')
    expect(Number(order.price)).toBe(45000)

    // Nothing moves on an unpaid order.
    await apiRequest(app)
      .patch(`/api/orders/${order.id}/milestones`)
      .auth(tailor.token)
      .send({ stage: 'fabric-received' })
      .expect(422)
    await apiRequest(app).get(`/api/orders/${order.id}/measurements`).auth(tailor.token).expect(403)

    // Only the client can pay.
    await apiRequest(app).post(`/api/orders/${order.id}/pay`).auth(tailor.token).expect(403)

    const init = await apiRequest(app).post(`/api/orders/${order.id}/pay`).auth(client.token)

    expect(init.status, init.text).toBe(201)
    expect(init.body.data.amount).toBe(45000)
    expect(init.body.data.reference).toMatch(/^sew_/)
    expect(stub.transaction.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ amount: '4500000', reference: init.body.data.reference }),
    )

    const { reference } = init.body.data

    // A charge for less than the amount due does not start the order.
    stub.transaction.verify.mockResolvedValueOnce({
      status: true,
      data: { status: 'success', reference, amount: 100, currency: 'NGN' },
    })

    const short = await apiRequest(app).get(`/api/payments/${reference}/verify`).auth(client.token)

    expect(short.body.data.paid).toBe(false)
    expect((await Job.query().find(order.id))?.status).toBe('pending_payment')

    stub.transaction.verify.mockResolvedValueOnce({
      status: true,
      data: { status: 'success', reference, amount: 4500000, currency: 'NGN' },
    })

    const verified = await apiRequest(app)
      .get(`/api/payments/${reference}/verify`)
      .auth(client.token)

    expect(verified.body.data).toMatchObject({ paid: true, orderStatus: 'active' })

    const paid = await Job.query().findOrFail(order.id)

    expect(paid.paidAt).toBeTruthy()

    const shown = await apiRequest(app).get(`/api/orders/${order.id}`).auth(client.token)

    expect(shown.body.data).toMatchObject({ status: 'active', amountDue: 45000 })
    expect(shown.body.data.paidAt).toBeTruthy()

    await apiRequest(app)
      .patch(`/api/orders/${order.id}/milestones`)
      .auth(tailor.token)
      .send({ stage: 'fabric-received' })
      .expect(200)

    // A paid order is not paid twice.
    await apiRequest(app).post(`/api/orders/${order.id}/pay`).auth(client.token).expect(422)
  })

  it('starts the order from a signed charge webhook, exactly once', async () => {
    stubPaystack()
    const { client, order } = await acceptedOrder({ kind: 'fixed', amount: 30000 })
    const init = await apiRequest(app).post(`/api/orders/${order.id}/pay`).auth(client.token)
    const { raw, signature } = signedWebhook(init.body.data.reference, 3000000)

    for (let i = 0; i < 2; i++) {
      await apiRequest(app)
        .post('/api/webhooks/paystack')
        .set('content-type', 'application/json')
        .set('x-paystack-signature', signature)
        .send(raw)
        .expect(200)
    }

    expect((await Job.query().find(order.id))?.status).toBe('active')
  })

  it('makes the tailor quote an open-budget or international request before accepting', async () => {
    const { order } = await acceptedOrder({ kind: 'open' }, { price: 62000 })

    expect(Number(order.price)).toBe(62000)

    const client = await user('client')
    const tailor = await user('tailor')
    const abroad = await apiRequest(app)
      .post('/api/sew-requests')
      .auth(client.token)
      .send({
        providerId: tailor.profileId,
        designReference: { kind: 'description', description: 'Agbada for London' },
        fabricHandling: 'provider-sources',
        budget: { kind: 'fixed', amount: 80000 },
        shipping: { international: true, country: 'United Kingdom' },
      })
    const shown = await apiRequest(app)
      .get(`/api/tailor/inbox/${abroad.body.data.id}`)
      .auth(tailor.token)

    expect(shown.body.data.needsQuote).toBe(true)

    await apiRequest(app)
      .patch(`/api/tailor/inbox/${abroad.body.data.id}/accept`)
      .auth(tailor.token)
      .expect(422)
    await apiRequest(app)
      .patch(`/api/tailor/inbox/${abroad.body.data.id}/accept`)
      .auth(tailor.token)
      .send({ price: 115000 })
      .expect(200)
  })

  it('counts only paid jobs toward the tailor balance', async () => {
    const { tailor, order } = await acceptedOrder({ kind: 'fixed', amount: 50000 })

    await order.fill({ status: 'completed' }).save()

    const unpaid = await apiRequest(app).get('/api/me/tailor/balance').auth(tailor.token)

    expect(unpaid.body.data).toMatchObject({ available: 0, lifetime: 0 })

    await order.fill({ paidAt: new Date() }).save()

    const paid = await apiRequest(app).get('/api/me/tailor/balance').auth(tailor.token)

    expect(paid.body.data.lifetime).toBeGreaterThan(0)
  })

  it('cancels orders left unpaid past the payment window', async () => {
    const stale = await acceptedOrder({ kind: 'fixed', amount: 20000 })
    const fresh = await acceptedOrder({ kind: 'fixed', amount: 20000 })

    await Job.query()
      .where({ id: stale.order.id })
      .update({ createdAt: new Date(Date.now() - 73 * HOUR_MS) })

    expect(await SewOrderPayments.expireUnpaid()).toBeGreaterThanOrEqual(1)
    expect((await Job.query().find(stale.order.id))?.status).toBe('cancelled')
    expect((await Job.query().find(fresh.order.id))?.status).toBe('pending_payment')
  })
})
