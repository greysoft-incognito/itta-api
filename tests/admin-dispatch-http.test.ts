import { afterAll, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { Rider } from 'src/app/models/Rider'
import { Shipment } from 'src/app/models/Shipment'
import { ShipmentEvent } from 'src/app/models/ShipmentEvent'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

/** Ops provisions a rider, assigns a run, takes it back, and cancels an assigned run. */

const userIds: string[] = []
const shipmentIds: string[] = []

async function admin() {
  const user = await new User()
    .fill({
      firstName: 'Ops',
      lastName: 'Admin',
      email: `ops-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'admin',
    })
    .save()

  userIds.push(user.id)

  return (await auth.create(user)).token
}

async function run() {
  const party = (role: 'tailor' | 'client') => ({
    role,
    id: randomUUID(),
    name: role,
    phone: null,
    address: null,
  })
  const shipment = await new Shipment()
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
    })
    .save()

  shipmentIds.push(shipment.id)

  return shipment
}

describe('Admin dispatch HTTP', () => {
  afterAll(async () => {
    for (const id of shipmentIds) {
      await ShipmentEvent.query().where({ shipmentId: id }).delete()
      await Shipment.query().where({ id }).delete()
    }
    for (const id of userIds) {
      await Rider.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
  })

  it('provisions a rider, assigns and takes back a run, and frees the rider on cancel', async () => {
    const token = await admin()
    const email = `rider-${randomUUID()}@example.com`
    const phone = `080${String(Date.now()).slice(-8)}`

    const created = await apiRequest(app)
      .post('/api/admin/riders')
      .auth(token)
      .send({ name: 'Musa Bello', email, phone, city: 'Lagos', vehicle: 'bike' })

    expect(created.status, created.text).toBe(201)
    const riderId = created.body.data.id

    userIds.push((await User.query().where({ email }).firstOrFail()).id)

    const again = await apiRequest(app)
      .post('/api/admin/riders')
      .auth(token)
      .send({ name: 'Musa Bello', email, phone, city: 'Lagos', vehicle: 'bike' })

    expect(again.status).toBe(409)

    // Assign, then take it back: the run returns to the pool and the rider is free.
    const first = await run()
    const assigned = await apiRequest(app)
      .post(`/api/admin/shipments/${first.id}/assign`)
      .auth(token)
      .send({ riderId })

    expect(assigned.status, assigned.text).toBe(200)
    expect(assigned.body.data.status).toBe('assigned')

    const board = await apiRequest(app)
      .get('/api/admin/shipments?status=active&perPage=100')
      .auth(token)

    expect(board.body.data.some((s: { id: string }) => s.id === first.id)).toBe(true)

    const back = await apiRequest(app)
      .post(`/api/admin/shipments/${first.id}/unassign`)
      .auth(token)
      .send({ reason: 'Rider not responding' })

    expect(back.body.data.status).toBe('unassigned')
    expect((await Rider.query().findOrFail(riderId)).activeShipmentId).toBeNull()

    // Cancelling an assigned run frees its rider too.
    await apiRequest(app)
      .post(`/api/admin/shipments/${first.id}/assign`)
      .auth(token)
      .send({ riderId })
    const cancelled = await apiRequest(app)
      .patch(`/api/shipments/${first.id}/cancel`)
      .auth(token)
      .send({ reason: 'Customer cancelled' })

    expect(cancelled.status, cancelled.text).toBe(200)
    expect((await Rider.query().findOrFail(riderId)).activeShipmentId).toBeNull()
  })
})
