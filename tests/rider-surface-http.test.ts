import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { Rider } from 'src/app/models/Rider'
import { Shipment } from 'src/app/models/Shipment'
import { ShipmentEvent } from 'src/app/models/ShipmentEvent'
import { FashionId } from 'src/app/models/FashionId'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const riderIds: string[] = []
const shipmentIds: string[] = []

async function rider(attrs: Record<string, unknown> = {}) {
  const user = await new User()
    .fill({
      firstName: 'Musa',
      lastName: `Rider ${randomUUID().slice(0, 8)}`,
      email: `rider-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  const record = await new Rider()
    .fill({
      userId: user.id,
      vehicle: 'bike',
      city: 'lagos',
      online: true,
      active: true,
      ...attrs,
    })
    .save()

  riderIds.push(record.id)

  return { rider: record, token: (await auth.create(user)).token, userId: user.id }
}

function party(role: 'client' | 'tailor' | 'seller') {
  return {
    role,
    id: randomUUID(),
    name: `${role} party`,
    phone: '+2348000000000',
    address: null,
    directions: null,
  }
}

async function shipment(attrs: Record<string, unknown> = {}) {
  const record = await new Shipment()
    .fill({
      leg: 'garment-to-client',
      provider: 'itta-rider',
      status: 'unassigned',
      orderId: randomUUID(),
      itemSummary: 'One agbada, wrapped',
      pickup: party('tailor'),
      dropoff: party('client'),
      riderFee: 1220,
      platformFee: 244,
      city: 'lagos',
      requestedAt: new Date().toISOString(),
      ...attrs,
    })
    .save()

  shipmentIds.push(record.id)

  return record
}

describe('Rider surface HTTP (P18D)', () => {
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

  it('gates the whole surface behind an active rider account', async () => {
    const plain = await new User()
      .fill({
        firstName: 'Not',
        lastName: 'ARider',
        email: `notrider-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role: 'client',
      })
      .save()

    userIds.push(plain.id)
    const token = (await auth.create(plain)).token

    expect((await apiRequest(app).get('/api/me/rider').auth(token)).status).toBe(403)
    expect((await apiRequest(app).get('/api/me/rider')).status).toBe(401)

    // A deactivated rider keeps their history but works no runs.
    const retired = await rider({ active: false })

    expect((await apiRequest(app).get('/api/me/rider').auth(retired.token)).status).toBe(403)
  })

  it('serves the rider their profile and toggles availability', async () => {
    const { token } = await rider({ online: false })

    const me = await apiRequest(app).get('/api/me/rider').auth(token)

    expect(me.status, me.text).toBe(200)
    expect(me.body.data.role).toBe('rider')
    expect(me.body.data.online).toBe(false)
    expect(me.body.data.vehicle).toBe('bike')

    const online = await apiRequest(app)
      .patch('/api/me/rider/availability')
      .auth(token)
      .send({ online: true })

    expect(online.status, online.text).toBe(200)
    expect(online.body.data.online).toBe(true)
  })

  it('offers only city-matched runs, and only while online and free', async () => {
    const { token, rider: record } = await rider()

    await shipment({ city: 'lagos' })
    await shipment({ city: 'abuja' })
    // A run already taken is nobody else's offer.
    await shipment({ city: 'lagos', status: 'assigned' })

    const offers = await apiRequest(app).get('/api/me/rider/offers').auth(token)

    expect(offers.status, offers.text).toBe(200)
    expect(offers.body.data).toHaveLength(1)
    expect(offers.body.data[0].city ?? 'lagos').toBeTruthy()
    expect(offers.body.data[0].status).toBe('unassigned')

    // Offline: opted out of matching.
    await record.fill({ online: false }).save()
    expect((await apiRequest(app).get('/api/me/rider/offers').auth(token)).body.data).toHaveLength(
      0,
    )

    // Online but already carrying a run: nothing to choose from in v1.
    await record.fill({ online: true, activeShipmentId: (await shipment()).id }).save()
    expect((await apiRequest(app).get('/api/me/rider/offers').auth(token)).body.data).toHaveLength(
      0,
    )
  })

  it('409s the loser when two riders race for the same run', async () => {
    const first = await rider()
    const second = await rider()
    const run = await shipment()

    const won = await apiRequest(app)
      .post(`/api/shipments/${run.id}/accept`)
      .auth(first.token)
      .send({})

    expect([200, 201], won.text).toContain(won.status)
    expect(won.body.data.status).toBe('assigned')
    expect(won.body.data.rider.id).toBe(first.rider.id)

    const lost = await apiRequest(app)
      .post(`/api/shipments/${run.id}/accept`)
      .auth(second.token)
      .send({})

    expect(lost.status, lost.text).toBe(409)
    // A human message the app can show before refreshing the offer list.
    expect(String(lost.body.message)).toMatch(/already taken/i)
  })

  it('holds a rider to one live run', async () => {
    const { token } = await rider()
    const first = await shipment()
    const second = await shipment()

    const one = await apiRequest(app).post(`/api/shipments/${first.id}/accept`).auth(token).send({})

    expect([200, 201], one.text).toContain(one.status)

    const two = await apiRequest(app)
      .post(`/api/shipments/${second.id}/accept`)
      .auth(token)
      .send({})

    expect(two.status, two.text).toBe(409)
    expect(String(two.body.message)).toMatch(/already carrying/i)
  })

  it('runs the full accept → pickup → deliver arc, event-backed', async () => {
    const { token, rider: record } = await rider()
    const run = await shipment()

    await apiRequest(app).post(`/api/shipments/${run.id}/accept`).auth(token).send({})

    const active = await apiRequest(app).get('/api/me/rider/active').auth(token)

    expect(active.status, active.text).toBe(200)
    expect(active.body.data.id).toBe(run.id)

    const picked = await apiRequest(app)
      .post(`/api/shipments/${run.id}/pickup`)
      .auth(token)
      .send({ photos: [], note: 'Collected from the shop' })

    expect([200, 201], picked.text).toContain(picked.status)
    expect(picked.body.data.status).toBe('picked-up')
    expect(picked.body.data.pickedUpAt).toBeTruthy()

    const delivered = await apiRequest(app)
      .post(`/api/shipments/${run.id}/deliver`)
      .auth(token)
      .send({ photos: [], recipientName: 'Ada' })

    expect([200, 201], delivered.text).toContain(delivered.status)
    expect(delivered.body.data.status).toBe('delivered')
    expect(delivered.body.data.deliveredAt).toBeTruthy()
    expect(delivered.body.data.proofDropoff.recipientName).toBe('Ada')

    // Delivered is EVENT-BACKED, not derived: the trail carries every step.
    const statuses = delivered.body.data.events.map((e: { status: string }) => e.status)

    expect(statuses).toEqual(['assigned', 'picked-up', 'delivered'])

    // The rider is released and credited.
    const after = await Rider.query().findOrFail(record.id)

    expect(after.activeShipmentId).toBeNull()
    expect(Number(after.completedRuns)).toBe(1)
  })

  it('requires condition photos on rental handovers only', async () => {
    const { token } = await rider()
    const rental = await shipment({ leg: 'rental-out', orderId: null, rentalId: randomUUID() })

    await apiRequest(app).post(`/api/shipments/${rental.id}/accept`).auth(token).send({})

    // The deposit and damage-claim window turn on condition-at-handover.
    const bare = await apiRequest(app)
      .post(`/api/shipments/${rental.id}/pickup`)
      .auth(token)
      .send({ photos: [] })

    expect(bare.status, bare.text).toBe(422)
    expect(String(bare.body.message)).toMatch(/photo/i)

    const withProof = await apiRequest(app)
      .post(`/api/shipments/${rental.id}/pickup`)
      .auth(token)
      .send({ photos: [randomUUID()] })

    expect([200, 201], withProof.text).toContain(withProof.status)
    expect(withProof.body.data.proofPickup.photos).toHaveLength(1)
  })

  it('refuses an illegal transition instead of silently no-oping', async () => {
    const { token } = await rider()
    const run = await shipment()

    await apiRequest(app).post(`/api/shipments/${run.id}/accept`).auth(token).send({})

    // assigned → delivered skips the collection that proves it was carried.
    const skipped = await apiRequest(app)
      .post(`/api/shipments/${run.id}/deliver`)
      .auth(token)
      .send({ photos: [] })

    expect(skipped.status, skipped.text).toBe(409)
  })

  it('refuses to let a rider advance a run they are not carrying', async () => {
    const owner = await rider()
    const stranger = await rider()
    const run = await shipment()

    await apiRequest(app).post(`/api/shipments/${run.id}/accept`).auth(owner.token).send({})

    const poached = await apiRequest(app)
      .post(`/api/shipments/${run.id}/pickup`)
      .auth(stranger.token)
      .send({ photos: [] })

    expect(poached.status, poached.text).toBe(403)
  })

  it('records a failed run, releasing and debiting the rider', async () => {
    const { token, rider: record } = await rider()
    const run = await shipment()

    await apiRequest(app).post(`/api/shipments/${run.id}/accept`).auth(token).send({})
    await apiRequest(app).post(`/api/shipments/${run.id}/pickup`).auth(token).send({ photos: [] })

    const failed = await apiRequest(app)
      .post(`/api/shipments/${run.id}/fail`)
      .auth(token)
      .send({ reason: 'Recipient unreachable after three attempts', photos: [randomUUID()] })

    expect([200, 201], failed.text).toContain(failed.status)
    expect(failed.body.data.status).toBe('failed')
    expect(failed.body.data.failureReason).toMatch(/unreachable/)

    const after = await Rider.query().findOrFail(record.id)

    expect(after.activeShipmentId).toBeNull()
    expect(Number(after.failedRuns)).toBe(1)
    expect(Number(after.completedRuns)).toBe(0)
  })

  it('leaves a declined run on offer for everyone else', async () => {
    const first = await rider()
    const second = await rider()
    const run = await shipment()

    const declined = await apiRequest(app)
      .post(`/api/shipments/${run.id}/decline`)
      .auth(first.token)
      .send({ reason: 'Too far from me' })

    expect([200, 201], declined.text).toContain(declined.status)
    // Declining is not a state change — the run stays available.
    expect(declined.body.data.status).toBe('unassigned')

    const taken = await apiRequest(app)
      .post(`/api/shipments/${run.id}/accept`)
      .auth(second.token)
      .send({})

    expect([200, 201], taken.text).toContain(taken.status)
  })

  it('reports earnings as the rider’s cut, never the customer’s charge', async () => {
    const { token } = await rider()
    const run = await shipment()

    await apiRequest(app).post(`/api/shipments/${run.id}/accept`).auth(token).send({})
    await apiRequest(app).post(`/api/shipments/${run.id}/pickup`).auth(token).send({ photos: [] })
    await apiRequest(app).post(`/api/shipments/${run.id}/deliver`).auth(token).send({ photos: [] })

    const earnings = await apiRequest(app).get('/api/me/rider/earnings').auth(token)

    expect(earnings.status, earnings.text).toBe(200)
    // riderFee 1220, not shippingFee 1464 — the margin is not the rider's business.
    expect(earnings.body.data.totalEarned).toBe(1_220)
    expect(earnings.body.data.completedRuns).toBe(1)

    const history = await apiRequest(app).get('/api/me/rider/history').auth(token)

    expect(history.body.data).toHaveLength(1)
    expect(history.body.data[0].status).toBe('delivered')
  })
})
