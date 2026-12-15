import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { payOrder } from './helpers/sew-order-payment'
import { verifyKyc } from './helpers/kyc'

const postIds: string[] = []
const userIds: string[] = []
let clientToken = ''
let tailorToken = ''
let clientUserId = ''
let providerUserId = ''

async function makeUser(role: 'client' | 'tailor'): Promise<User> {
  const user = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Zainab' : 'Amina',
      lastName: `${role} ${randomUUID().slice(0, 8)}`,
      email: `ol-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  return user
}

async function tailorToken_(): Promise<string> {
  const tailor = await makeUser('tailor')

  await new TailorProfile()
    .fill({ userId: tailor.id, specialisms: [], rating: 0, reviewCount: 0 })
    .save()

  await verifyKyc(tailor.id)

  return (await auth.create(tailor)).token
}

describe('Order lifecycle HTTP', () => {
  beforeAll(async () => {
    const client = await makeUser('client')

    await new ClientProfile().fill({ userId: client.id }).save()
    clientToken = (await auth.create(client)).token
    clientUserId = client.id

    const tailor = await makeUser('tailor')

    await new TailorProfile()
      .fill({ userId: tailor.id, specialisms: [], rating: 0, reviewCount: 0 })
      .save()
    await verifyKyc(tailor.id)
    tailorToken = (await auth.create(tailor)).token
    providerUserId = tailor.id
  })

  afterEach(async () => {
    // Deleting the post cascades bid → order → milestones.
    for (const id of postIds) await SewRequest.query().where({ id }).delete()
    postIds.length = 0
    // The client/tailor users are shared across cases, so clear their
    // notifications between runs to keep per-test counts deterministic.
    for (const id of [clientUserId, providerUserId]) {
      await UserNotification.query().where({ userId: id }).delete()
    }
  })

  afterAll(async () => {
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
  })

  async function acceptedOrder() {
    const post = await apiRequest(app)
      .post('/api/sew-posts')
      .auth(clientToken)
      .send({
        body: 'Ankara co-ord set for a weekend event.',
        tags: ['Ankara'],
        budget: { kind: 'fixed', amount: 40000 },
      })

    postIds.push(post.body.data.id)
    const bid = await apiRequest(app)
      .post(`/api/sew-posts/${post.body.data.id}/bids`)
      .auth(tailorToken)
      .send({
        amount: 38000,
        estimatedDays: 12,
        message: 'On it.',
      })
    const accepted = await apiRequest(app)
      .post(`/api/bids/${bid.body.data.id}/accept`)
      .auth(clientToken)
      .send({})

    await payOrder(clientToken, accepted.body.data.order.id)

    return accepted.body.data.order
  }

  it('creates an order with milestones and runs the delivery lifecycle', async () => {
    const order = await acceptedOrder()

    expect(order.fashionId).toMatch(/^ITT-P-/)
    expect(order.currentStage).toBe('request-accepted')
    expect(order.milestones).toHaveLength(6)
    expect(order.milestones[0].reachedAt).toBeTruthy()
    expect(order.milestones[1].reachedAt).toBeNull()
    expect(order.promisedDate).toBeTruthy()
    expect(order.originalPromisedDate).toBe(order.promisedDate)
    expect(order.deadlineState).toBeTruthy()
    const orderId = order.id

    // it appears in the tailor's order list
    const list = await apiRequest(app).get('/api/orders').auth(tailorToken)

    expect(list.body.data.some((o: { id: string }) => o.id === orderId)).toBe(true)

    // out-of-order advance is rejected
    const skip = await apiRequest(app)
      .patch(`/api/orders/${orderId}/milestones`)
      .auth(tailorToken)
      .send({ stage: 'delivered' })

    expect(skip.status).toBe(422)

    // tailor advances in order through delivery
    for (const stage of ['fabric-received', 'cutting-started', 'sewing-in-progress', 'delivered']) {
      const res = await apiRequest(app)
        .patch(`/api/orders/${orderId}/milestones`)
        .auth(tailorToken)
        .send({ stage, note: `${stage} done` })

      expect(res.status, res.text).toBe(200)
      expect(res.body.data.currentStage).toBe(stage)
    }
    const delivered = await apiRequest(app).get(`/api/orders/${orderId}`).auth(tailorToken)

    expect(delivered.body.data.deliveredDate).toBeTruthy()
    expect(delivered.body.data.status).toBe('active') // not complete until client confirms

    // each milestone advance notifies the client
    const milestoneNotes = (
      await UserNotification.query()
        .where({ userId: clientUserId, type: 'MILESTONE_UPDATED' })
        .get()
    ).all()

    expect(milestoneNotes.length).toBeGreaterThanOrEqual(1)

    // a tailor cannot confirm receipt; the client can
    const tailorConfirm = await apiRequest(app)
      .patch(`/api/orders/${orderId}/received`)
      .auth(tailorToken)

    expect(tailorConfirm.status).toBe(403)

    const received = await apiRequest(app)
      .patch(`/api/orders/${orderId}/received`)
      .auth(clientToken)

    expect(received.status, received.text).toBe(200)
    expect(received.body.data.status).toBe('completed')
    expect(received.body.data.currentStage).toBe('review-rating')
    // tailor avatar is hydrated onto the order (null here — the test tailor has none)
    expect(received.body.data).toHaveProperty('tailorAvatar')

    // completion notifies the tailor and credits their order-completed quest
    const completedNotes = (
      await UserNotification.query()
        .where({ userId: providerUserId, type: 'ORDER_COMPLETED' })
        .get()
    ).all()

    expect(completedNotes).toHaveLength(1)
    const gam = await apiRequest(app).get('/api/me/gamification').auth(tailorToken)

    expect(gam.body.data.claimable).toContain('fx-d-milestone')
  })

  it('blocks non-participants and premature receipt', async () => {
    const order = await acceptedOrder()

    // receipt before delivery is rejected
    const early = await apiRequest(app).patch(`/api/orders/${order.id}/received`).auth(clientToken)

    expect(early.status).toBe(422)

    // an unrelated tailor cannot view the order
    const stranger = await tailorToken_()
    const forbidden = await apiRequest(app).get(`/api/orders/${order.id}`).auth(stranger)

    expect(forbidden.status).toBe(403)
  })
})
