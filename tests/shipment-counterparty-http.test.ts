import { afterEach, describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { FashionId } from 'src/app/models/FashionId'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Rider } from 'src/app/models/Rider'
import { SewRequest } from 'src/app/models/SewRequest'
import { Shipment } from 'src/app/models/Shipment'
import { ShipmentEvent } from 'src/app/models/ShipmentEvent'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { payOrder } from './helpers/sew-order-payment'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const postIds: string[] = []
const riderIds: string[] = []

async function account(role: 'client' | 'tailor') {
  const user = await new User()
    .fill({
      firstName: role === 'tailor' ? 'Folake' : 'Tunde',
      lastName: `Ship ${randomUUID().slice(0, 8)}`,
      email: `ship-${role}-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  if (role === 'tailor') {
    await new TailorProfile()
      .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
      .save()
  } else {
    await user.profile().make().save()
  }

  await verifyKyc(user.id)

  return { user, token: (await auth.create(user)).token }
}

/** Drive a real order all the way to the sewing milestone. */
async function orderAtSewing() {
  const client = await account('client')
  const tailor = await account('tailor')

  const address = await apiRequest(app).post('/api/me/addresses').auth(client.token).send({
    line1: '12 Adeola Odeku',
    city: 'Lagos',
    state: 'Lagos',
    country: 'NG',
  })

  expect(address.status, address.text).toBe(201)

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
    .send({ amount: 60000, estimatedDays: 14, message: 'Happy to take this on.' })

  expect(bid.status, bid.text).toBe(201)

  const accepted = await apiRequest(app)
    .post(`/api/bids/${bid.body.data.id}/accept`)
    .auth(client.token)
    .send({ deliveryAddressId: address.body.data.id })

  expect([200, 201], accepted.text).toContain(accepted.status)

  const orderId = accepted.body.data.order.id as string

  await payOrder(client.token, orderId)

  // Walk the tailor up to the sewing milestone, which is what creates the run.
  for (const stage of ['fabric-received', 'cutting-started', 'sewing-in-progress']) {
    const step = await apiRequest(app)
      .patch(`/api/orders/${orderId}/milestones`)
      .auth(tailor.token)
      .send({ stage })

    expect(step.status, step.text).toBe(200)
  }

  return { client, tailor, orderId, lockedFee: accepted.body.data.order.deliveryFee as number }
}

async function makeRider() {
  const user = await new User()
    .fill({
      firstName: 'Musa',
      lastName: `Rider ${randomUUID().slice(0, 8)}`,
      email: `shiprider-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  const rider = await new Rider()
    .fill({ userId: user.id, vehicle: 'bike', city: 'lagos', online: true, active: true })
    .save()

  riderIds.push(rider.id)

  return { rider, token: (await auth.create(user)).token }
}

describe('Shipment counterparty surface (P18E)', () => {
  afterEach(async () => {
    for (const id of postIds) {
      const orders = (await Job.query().where({ postId: id }).get()).all()

      for (const order of orders) {
        for (const shipment of (await Shipment.query().where({ orderId: order.id }).get()).all()) {
          await ShipmentEvent.query().where({ shipmentId: shipment.id }).delete()
          await FashionId.query()
            .where({ resourceType: 'Shipment', resourceId: shipment.id })
            .delete()
          await Shipment.query().where({ id: shipment.id }).delete()
        }
      }
      await Job.query().where({ postId: id }).delete()
      await Bid.query().where({ postId: id }).delete()
      await SewRequest.query().where({ id }).delete()
    }
    for (const id of riderIds) await Rider.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    postIds.length = riderIds.length = userIds.length = 0
  })

  it('creates the garment run as a DRAFT when sewing completes', async () => {
    const { tailor, orderId, lockedFee } = await orderAtSewing()

    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)

    expect(runs.status, runs.text).toBe(200)
    expect(runs.body.data).toHaveLength(1)

    const run = runs.body.data[0]

    expect(run.leg).toBe('garment-to-client')
    // Draft, NOT offered: the record exists before the garment is in a bag.
    expect(run.status).toBe('draft')
    expect(run.requestedAt).toBeNull()
    expect(run.fashionId).toMatch(/^ITT-S-/)

    // The run splits the fee LOCKED at acceptance rather than re-pricing it.
    expect(run.riderFee).toBeLessThan(lockedFee)
    expect(run.riderFee).toBeGreaterThan(0)
  })

  it('offers the run only when the holding party asks, and only them', async () => {
    const { client, tailor, orderId } = await orderAtSewing()
    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)
    const runId = runs.body.data[0].id

    // The client is the recipient, not the holder — they cannot offer it.
    const wrongParty = await apiRequest(app)
      .post(`/api/shipments/${runId}/request-pickup`)
      .auth(client.token)
      .send({})

    expect(wrongParty.status, wrongParty.text).toBe(403)

    const offered = await apiRequest(app)
      .post(`/api/shipments/${runId}/request-pickup`)
      .auth(tailor.token)
      .send({})

    expect([200, 201], offered.text).toContain(offered.status)
    expect(offered.body.data.status).toBe('unassigned')
    expect(offered.body.data.requestedAt).toBeTruthy()
  })

  it('reaches a rider end-to-end once pickup is requested', async () => {
    const { tailor, orderId } = await orderAtSewing()
    const rider = await makeRider()

    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)
    const runId = runs.body.data[0].id

    // A draft is invisible to the rider pool until it is offered.
    const before = await apiRequest(app).get('/api/me/rider/offers').auth(rider.token)

    expect(before.body.data.map((r: { id: string }) => r.id)).not.toContain(runId)

    await apiRequest(app).post(`/api/shipments/${runId}/request-pickup`).auth(tailor.token).send({})

    const after = await apiRequest(app).get('/api/me/rider/offers').auth(rider.token)

    expect(after.body.data.map((r: { id: string }) => r.id)).toContain(runId)
  })

  it('shows each counterparty their own runs and hides everyone else’s', async () => {
    const { client, tailor, orderId } = await orderAtSewing()
    const stranger = await account('client')

    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)
    const runId = runs.body.data[0].id

    for (const token of [client.token, tailor.token]) {
      const mine = await apiRequest(app).get('/api/me/shipments').auth(token)

      expect(mine.status, mine.text).toBe(200)
      expect(mine.body.data.map((r: { id: string }) => r.id)).toContain(runId)

      expect((await apiRequest(app).get(`/api/shipments/${runId}`).auth(token)).status).toBe(200)
    }

    const outsider = await apiRequest(app).get(`/api/shipments/${runId}`).auth(stranger.token)

    expect(outsider.status, outsider.text).toBe(403)
    expect(
      (await apiRequest(app).get('/api/me/shipments').auth(stranger.token)).body.data,
    ).toHaveLength(0)
  })

  it('advances the sewing milestone when a garment is collected (§8.z rule 8)', async () => {
    const { client, tailor } = await account('client').then(async (client) => {
      const tailor = await account('tailor')

      return { client, tailor }
    })

    // Build an order that stops SHORT of sewing, then attach a run by hand so the
    // pickup request is what moves the milestone.
    const post = await apiRequest(app)
      .post('/api/sew-posts')
      .auth(client.token)
      .send({
        body: 'Simple kaftan.',
        budget: { kind: 'fixed', amount: 30000 },
      })

    postIds.push(post.body.data.id)

    const bid = await apiRequest(app)
      .post(`/api/sew-posts/${post.body.data.id}/bids`)
      .auth(tailor.token)
      .send({ amount: 28000, estimatedDays: 7 })
    const accepted = await apiRequest(app)
      .post(`/api/bids/${bid.body.data.id}/accept`)
      .auth(client.token)
      .send({})
    const orderId = accepted.body.data.order.id

    await payOrder(client.token, orderId)
    await apiRequest(app)
      .patch(`/api/orders/${orderId}/milestones`)
      .auth(tailor.token)
      .send({ stage: 'fabric-received' })

    const run = await new Shipment()
      .fill({
        leg: 'garment-to-client',
        provider: 'itta-rider',
        status: 'draft',
        orderId,
        itemSummary: 'Simple kaftan',
        pickup: {
          role: 'tailor',
          id: tailor.user.id,
          name: 'Tailor',
          phone: null,
          address: null,
          directions: null,
        },
        dropoff: {
          role: 'client',
          id: client.user.id,
          name: 'Client',
          phone: null,
          address: null,
          directions: null,
        },
        riderFee: 1220,
        platformFee: 244,
        city: 'lagos',
      })
      .save()

    await apiRequest(app)
      .post(`/api/shipments/${run.id}/request-pickup`)
      .auth(tailor.token)
      .send({})

    const order = await apiRequest(app).get(`/api/orders/${orderId}`).auth(client.token)

    expect(order.body.data.currentStage).toBe('sewing-in-progress')

    // Backfilled stages say so rather than pretending they were logged live.
    const sewing = order.body.data.milestones.find(
      (m: { stage: string }) => m.stage === 'sewing-in-progress',
    )

    expect(sewing.reachedAt).toBeTruthy()
    expect(String(sewing.note)).toMatch(/inferred/i)
  })

  it('cancels only before a rider has collected', async () => {
    const { client, tailor, orderId } = await orderAtSewing()
    const rider = await makeRider()

    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)
    const runId = runs.body.data[0].id

    await apiRequest(app).post(`/api/shipments/${runId}/request-pickup`).auth(tailor.token).send({})
    await apiRequest(app).post(`/api/shipments/${runId}/accept`).auth(rider.token).send({})
    await apiRequest(app)
      .post(`/api/shipments/${runId}/pickup`)
      .auth(rider.token)
      .send({ photos: [] })

    // In a rider's hands, withdrawal is a failure or a dispute — not a cancel.
    const late = await apiRequest(app)
      .patch(`/api/shipments/${runId}/cancel`)
      .auth(client.token)
      .send({ reason: 'Changed my mind' })

    expect(late.status, late.text).toBe(409)
  })

  it('does not create a second run when the milestone is re-advanced', async () => {
    const { tailor, orderId } = await orderAtSewing()

    await apiRequest(app)
      .patch(`/api/orders/${orderId}/milestones`)
      .auth(tailor.token)
      .send({ stage: 'sewing-in-progress' })

    const runs = await apiRequest(app).get(`/api/orders/${orderId}/shipments`).auth(tailor.token)

    expect(runs.body.data).toHaveLength(1)
  })
})
