import { afterEach, describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { DEFAULT_PRICING } from 'src/app/support/delivery-pricing'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { SewRequest } from 'src/app/models/SewRequest'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const postIds: string[] = []

async function freshClient() {
  const user = await new User()
    .fill({
      firstName: 'Deliver',
      lastName: `Client ${randomUUID().slice(0, 8)}`,
      email: `del-client-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  await verifyKyc(user.id)

  return { user, token: (await auth.create(user)).token }
}

async function freshTailor() {
  const user = await new User()
    .fill({
      firstName: 'Deliver',
      lastName: `Tailor ${randomUUID().slice(0, 8)}`,
      email: `del-tailor-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)
  const profile = await new TailorProfile()
    .fill({
      userId: user.id,
      specialisms: [],
      rating: 0,
      reviewCount: 0,
    })
    .save()

  await verifyKyc(user.id)

  return { token: (await auth.create(user)).token, profileId: profile.id }
}

/** A post with one bid on it, ready to accept. */
async function postWithBid() {
  const client = await freshClient()
  const tailor = await freshTailor()

  const post = await apiRequest(app)
    .post('/api/sew-posts')
    .auth(client.token)
    .send({
      body: 'Aso-oke bridal set with gold accents.',
      budget: { kind: 'fixed', amount: 65000 },
    })

  expect(post.status, post.text).toBe(201)
  postIds.push(post.body.data.id)

  const bid = await apiRequest(app)
    .post(`/api/sew-posts/${post.body.data.id}/bids`)
    .auth(tailor.token)
    .send({
      amount: 60000,
      estimatedDays: 14,
      message: 'Happy to take this on.',
    })

  expect(bid.status, bid.text).toBe(201)

  return { client, tailor, postId: post.body.data.id as string, bidId: bid.body.data.id as string }
}

async function address(token: string, city = 'Lagos') {
  const res = await apiRequest(app).post('/api/me/addresses').auth(token).send({
    line1: '12 Adeola Odeku',
    city,
    state: 'Lagos',
    country: 'NG',
  })

  expect(res.status, res.text).toBe(201)

  return res.body.data.id as string
}

describe('Order delivery + awarded links (P18C)', () => {
  afterEach(async () => {
    for (const id of postIds) {
      await Job.query().where({ postId: id }).delete()
      await Bid.query().where({ postId: id }).delete()
      await SewRequest.query().where({ id }).delete()
    }
    for (const id of userIds) await User.query().where({ id }).delete()
    postIds.length = userIds.length = 0
  })

  it('quotes and locks the delivery fee at bid acceptance', async () => {
    const { client, bidId } = await postWithBid()
    const addressId = await address(client.token)

    const accepted = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({ hardStopDate: '2026-12-01', deliveryAddressId: addressId })

    expect([200, 201], accepted.text).toContain(accepted.status)

    const order = accepted.body.data.order

    expect(order, 'acceptance must create the order synchronously').toBeTruthy()
    expect(order.deliveryAddressId).toBe(addressId)
    expect(order.deliveryFee).toBeGreaterThan(0)

    // The address is SNAPSHOTTED, not merely referenced — people move, and
    // the run must use what both sides agreed at acceptance.
    expect(order.deliveryAddress).toBeTruthy()
    expect(order.deliveryAddress.line1).toBe('12 Adeola Odeku')

    // The locked figure is the customer-facing total, never the rider's cut.
    expect(order.deliveryFee % DEFAULT_PRICING.roundingStep).toBe(0)
  })

  it('accepts without an address rather than blocking the conversion', async () => {
    const { client, bidId } = await postWithBid()

    // A client may have no saved address yet. Acceptance is the app's primary
    // conversion — it must not fail for want of one.
    const accepted = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({ hardStopDate: '2026-12-01' })

    expect([200, 201], accepted.text).toContain(accepted.status)

    const order = accepted.body.data.order

    expect(order).toBeTruthy()
    expect(order.deliveryFee).toBeNull()
    expect(order.deliveryAddressId).toBeNull()
  })

  it('rejects an address the client does not own', async () => {
    const { client, bidId } = await postWithBid()
    const stranger = await freshClient()
    const theirs = await address(stranger.token)

    const accepted = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({ deliveryAddressId: theirs })

    expect(accepted.status, accepted.text).toBe(422)
    // The bid must survive a rejected acceptance so the client can retry.
    expect((await Bid.query().findOrFail(bidId)).status).toBe('pending')
  })

  it('stamps the produced order on both the bid and the post (§8.x)', async () => {
    const { client, postId, bidId } = await postWithBid()

    const accepted = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({})

    expect([200, 201], accepted.text).toContain(accepted.status)
    const orderId = accepted.body.data.order.id

    expect(accepted.body.data.bid.orderId, 'the accepted bid names its order').toBe(orderId)

    const post = await apiRequest(app).get(`/api/sew-posts/${postId}`).auth(client.token)

    expect(post.status, post.text).toBe(200)
    expect(post.body.data.state).toBe('awarded')
    expect(post.body.data.orderId, 'the awarded post links straight to its order').toBe(orderId)
  })

  it('stays idempotent on a repeated accept', async () => {
    const { client, bidId } = await postWithBid()

    const first = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({})

    expect([200, 201], first.text).toContain(first.status)

    const second = await apiRequest(app)
      .post(`/api/bids/${bidId}/accept`)
      .auth(client.token)
      .send({})

    expect([200, 201], second.text).toContain(second.status)
    expect(second.body.data.order.id).toBe(first.body.data.order.id)
  })
})
