import { afterEach, describe, expect, it } from 'vitest'

import { FashionId } from 'src/app/models/FashionId'
import { Hash } from '@arkstack/common'
import { Rental } from 'src/app/models/Rental'
import { RentalItem } from 'src/app/models/RentalItem'
import { Rider } from 'src/app/models/Rider'
import { Shipment } from 'src/app/models/Shipment'
import { ShipmentEvent } from 'src/app/models/ShipmentEvent'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { applyRentalPayment } from 'src/app/support/rental-payments'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const itemIds: string[] = []
const rentalIds: string[] = []
const riderIds: string[] = []

async function person(role: 'client' | 'seller') {
  const user = await new User()
    .fill({
      firstName: role === 'seller' ? 'Owner' : 'Renter',
      lastName: `R ${randomUUID().slice(0, 8)}`,
      email: `rent-${role}-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

async function listing(sellerId: string) {
  const item = await new RentalItem()
    .fill({
      sellerId,
      fashionId: `ITT-RNT-${randomUUID().slice(0, 8).toUpperCase()}`,
      sellerName: 'Owner R',
      name: `Lace gown ${randomUUID().slice(0, 6)}`,
      description: 'A lace gown for hire.',
      category: 'gown',
      pricePerDay: 5_000,
      deposit: 25_000,
      minDays: 1,
      maxDays: 30,
      published: true,
    })
    .save()

  itemIds.push(item.id)

  return item
}

/** Book, pay and confirm — the point at which the outbound run exists. */
async function confirmedRental() {
  const owner = await person('seller')
  const renter = await person('client')
  const item = await listing(owner.user.id)

  const address = await apiRequest(app).post('/api/me/addresses').auth(renter.token).send({
    line1: '9 Bourdillon Road',
    city: 'Lagos',
    state: 'Lagos',
    country: 'NG',
  })

  expect(address.status, address.text).toBe(201)

  const booked = await apiRequest(app).post('/api/me/rentals').auth(renter.token).send({
    itemId: item.id,
    startDate: '2027-03-10',
    endDate: '2027-03-12',
    deliveryAddressId: address.body.data.id,
  })

  expect(booked.status, booked.text).toBe(201)
  rentalIds.push(booked.body.data.id)

  const rental = await Rental.query().findOrFail(booked.body.data.id)
  const reference = `rent-${randomUUID()}`

  await rental.fill({ paymentReference: reference }).save()
  await applyRentalPayment(reference)

  return { owner, renter, rental: await Rental.query().findOrFail(rental.id) }
}

describe('Rental delivery legs (P18E)', () => {
  afterEach(async () => {
    for (const id of rentalIds) {
      for (const shipment of (await Shipment.query().where({ rentalId: id }).get()).all()) {
        await ShipmentEvent.query().where({ shipmentId: shipment.id }).delete()
        await FashionId.query()
          .where({ resourceType: 'Shipment', resourceId: shipment.id })
          .delete()
        await Shipment.query().where({ id: shipment.id }).delete()
      }
      await Rental.query().where({ id }).delete()
    }
    for (const id of riderIds) await Rider.query().where({ id }).delete()
    for (const id of itemIds) await RentalItem.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    rentalIds.length = riderIds.length = itemIds.length = userIds.length = 0
  })

  it('charges one round-trip delivery figure at booking', async () => {
    const { rental } = await confirmedRental()

    // 3 days x 5,000 = 15,000 + 25,000 deposit + the round-trip delivery.
    expect(rental.deliveryFee).toBeGreaterThan(0)
    expect(rental.total).toBe(40_000 + Number(rental.deliveryFee))
    // Never folded into the refundable deposit.
    expect(rental.deposit).toBe(25_000)
    expect(rental.deliveryAddress).toBeTruthy()
  })

  it('creates the outbound run as a draft once the booking is paid', async () => {
    const { owner, renter, rental } = await confirmedRental()

    const runs = await apiRequest(app)
      .get(`/api/me/rentals/${rental.id}/shipments`)
      .auth(renter.token)

    expect(runs.status, runs.text).toBe(200)
    expect(runs.body.data).toHaveLength(1)

    const out = runs.body.data[0]

    expect(out.leg).toBe('rental-out')
    expect(out.status).toBe('draft')
    // Owner hands over, renter receives.
    expect(out.pickup.id).toBe(owner.user.id)
    expect(out.dropoff.id).toBe(renter.user.id)
    // Half the round trip, since the other half pays for the return.
    expect(out.riderFee).toBeLessThan(Number(rental.deliveryFee))
  })

  it('creates the return run when the renter takes possession, reversed', async () => {
    const { owner, renter, rental } = await confirmedRental()

    await apiRequest(app).post(`/api/me/rentals/${rental.id}/collect`).auth(renter.token).send({})

    const runs = await apiRequest(app)
      .get(`/api/me/rentals/${rental.id}/shipments`)
      .auth(renter.token)

    expect(runs.body.data).toHaveLength(2)

    const back = runs.body.data.find((r: { leg: string }) => r.leg === 'rental-return')

    expect(back).toBeTruthy()
    expect(back.status).toBe('draft')
    // The return is the same journey in reverse.
    expect(back.pickup.id).toBe(renter.user.id)
    expect(back.dropoff.id).toBe(owner.user.id)
  })

  it('enforces condition photos at both ends of the round trip', async () => {
    const { owner, renter, rental } = await confirmedRental()

    const riderUser = await person('client')
    const rider = await new Rider()
      .fill({
        userId: riderUser.user.id,
        vehicle: 'bike',
        city: 'lagos',
        online: true,
        active: true,
      })
      .save()

    riderIds.push(rider.id)

    const runs = await apiRequest(app)
      .get(`/api/me/rentals/${rental.id}/shipments`)
      .auth(renter.token)
    const outId = runs.body.data[0].id

    // The owner holds the piece, so the owner offers the outbound run.
    await apiRequest(app).post(`/api/shipments/${outId}/request-pickup`).auth(owner.token).send({})
    await apiRequest(app).post(`/api/shipments/${outId}/accept`).auth(riderUser.token).send({})

    // The deposit and damage-claim window turn on condition-at-handover, so a
    // rental leg cannot be collected without evidence.
    const bare = await apiRequest(app)
      .post(`/api/shipments/${outId}/pickup`)
      .auth(riderUser.token)
      .send({ photos: [] })

    expect(bare.status, bare.text).toBe(422)

    const withProof = await apiRequest(app)
      .post(`/api/shipments/${outId}/pickup`)
      .auth(riderUser.token)
      .send({ photos: [randomUUID()] })

    expect([200, 201], withProof.text).toContain(withProof.status)

    // And again at the far end.
    const bareDrop = await apiRequest(app)
      .post(`/api/shipments/${outId}/deliver`)
      .auth(riderUser.token)
      .send({ photos: [] })

    expect(bareDrop.status, bareDrop.text).toBe(422)
  })

  it('books without delivery when the renter collects in person', async () => {
    const owner = await person('seller')
    const renter = await person('client')
    const item = await listing(owner.user.id)

    const booked = await apiRequest(app).post('/api/me/rentals').auth(renter.token).send({
      itemId: item.id,
      startDate: '2027-04-10',
      endDate: '2027-04-12',
    })

    expect(booked.status, booked.text).toBe(201)
    rentalIds.push(booked.body.data.id)

    const rental = await Rental.query().findOrFail(booked.body.data.id)

    expect(rental.deliveryFee).toBeNull()
    expect(rental.total).toBe(40_000)
  })

  it('hides a rental’s runs from people who are not party to it', async () => {
    const { rental } = await confirmedRental()
    const stranger = await person('client')

    const runs = await apiRequest(app)
      .get(`/api/me/rentals/${rental.id}/shipments`)
      .auth(stranger.token)

    expect(runs.status, runs.text).toBe(403)
  })
})
