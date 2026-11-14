import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'
import { randomUUID } from 'node:crypto'

import { Hash } from '@arkstack/common'
import { Rental } from 'src/app/models/Rental'
import { RentalItem } from 'src/app/models/RentalItem'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const userIds: string[] = []

async function seller() {
  const model = await new User()
    .fill({
      firstName: 'Sell',
      lastName: 'Er',
      email: `rs-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'seller',
    })
    .save()

  userIds.push(model.id)
  await new SellerProfile()
    .fill({
      userId: model.id,
      businessName: 'Bridal Treasures NG',
      location: 'Victoria Island, Lagos',
    })
    .save()

  return { model, token: (await auth.create(model)).token }
}

async function client() {
  const model = await new User()
    .fill({
      firstName: 'Cli',
      lastName: 'Ent',
      email: `rc-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

function isoIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

const itemPayload = {
  name: 'Pearl Royal Tiara',
  description: 'Handcrafted silver tiara with freshwater pearls.',
  category: 'accessory',
  pricePerDay: 8_500,
  deposit: 45_000,
  minDays: 1,
  maxDays: 7,
  imageUrl: 'https://example.test/tiara.jpg',
}

/** Initialise + verify a Paystack charge to drive a booking pending → confirmed. */
async function payAndConfirm(token: string, rentalId: string) {
  const init = await apiRequest(app).post(`/api/me/rentals/${rentalId}/pay`).auth(token)

  expect([200, 201], init.text).toContain(init.status)
  expect(String(init.body.data.reference)).toMatch(/^rent_/)
  expect(init.body.data.authorizationUrl).toBeTruthy()
  const verify = await apiRequest(app)
    .get(`/api/payments/${init.body.data.reference}/verify`)
    .auth(token)

  expect(verify.status, verify.text).toBe(200)

  return verify
}

describe('Rentals HTTP', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    clearPaystack()
    for (const id of userIds) {
      await Rental.query().where({ sellerId: id }).delete()
      await Rental.query().where({ clientId: id }).delete()
      await RentalItem.query().where({ sellerId: id }).delete()
      await SellerProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('lists an item, books it, runs the lifecycle, and resolves a damage claim', async () => {
    stubPaystack()
    const s = await seller()
    const c = await client()

    // Seller lists an item.
    const created = await apiRequest(app)
      .post('/api/me/seller/rental-items')
      .auth(s.token)
      .send(itemPayload)

    expect(created.status, created.text).toBe(201)
    const itemId = created.body.data.id

    expect(created.body.data).toMatchObject({
      name: 'Pearl Royal Tiara',
      pricePerDay: 8_500,
      sellerName: 'Bridal Treasures NG',
    })

    // Public browse + detail.
    const browse = await apiRequest(app).get('/api/rentals')

    expect(browse.body.data.some((i: { id: string }) => i.id === itemId)).toBe(true)
    const detail = await apiRequest(app).get(`/api/rentals/${itemId}`)

    expect(detail.body.data).toMatchObject({ id: itemId, bookedWindows: [] })

    // Terms.
    const terms = await apiRequest(app).get('/api/rentals/terms/current')

    expect(terms.body.data.version).toBeTruthy()
    expect(Array.isArray(terms.body.data.required)).toBe(true)

    // Client books a 3-day window → pending_payment, total = fee + deposit.
    const book = await apiRequest(app)
      .post('/api/me/rentals')
      .auth(c.token)
      .send({
        itemId,
        startDate: isoIn(2),
        endDate: isoIn(4),
        termsVersion: terms.body.data.version,
        termsAcceptedAt: new Date().toISOString(),
      })

    expect(book.status, book.text).toBe(201)
    expect(book.body.data).toMatchObject({
      status: 'pending_payment',
      rentalFee: 25_500,
      deposit: 45_000,
      total: 70_500,
    })
    const rentalId = book.body.data.id

    // Overlapping window is rejected.
    const clash = await apiRequest(app)
      .post('/api/me/rentals')
      .auth(c.token)
      .send({ itemId, startDate: isoIn(3), endDate: isoIn(5) })

    expect(clash.status).toBe(422)

    // Detail now reports the booked window.
    const detail2 = await apiRequest(app).get(`/api/rentals/${itemId}`)

    expect(detail2.body.data.bookedWindows.length).toBe(1)

    // Pay (Paystack init + verify) → confirmed; collect → collected; return → returned.
    const verify = await payAndConfirm(c.token, rentalId)

    expect(verify.body.data).toMatchObject({ paid: true, rentalStatus: 'confirmed' })
    expect(
      (await apiRequest(app).post(`/api/me/rentals/${rentalId}/collect`).auth(c.token)).body.data
        .status,
    ).toBe('collected')
    expect(
      (await apiRequest(app).post(`/api/me/rentals/${rentalId}/return`).auth(c.token)).body.data
        .status,
    ).toBe('returned')

    // Seller opens a damage claim (amount clamped to deposit).
    const claim = await apiRequest(app)
      .post(`/api/me/seller/rental-bookings/${rentalId}/damage-claim`)
      .auth(s.token)
      .send({
        amount: 999_999,
        reason: 'Hem torn at the back seam.',
        photoUrls: ['https://example.test/d1.jpg'],
      })

    expect(claim.status, claim.text).toBe(200)
    expect(claim.body.data).toMatchObject({ status: 'damage_claimed' })
    expect(claim.body.data.damageClaim.amount).toBe(45_000)

    // Renter disputes → disputed, with a dispute reference.
    const dispute = await apiRequest(app)
      .post(`/api/me/rentals/${rentalId}/dispute`)
      .auth(c.token)
      .send({ reason: 'The hem was already loose at pickup.' })

    expect(dispute.status, dispute.text).toBe(200)
    expect(dispute.body.data).toMatchObject({ status: 'disputed' })
    expect(dispute.body.data.disputeId).toBeTruthy()

    // The dispute is a real thread both sides of the rental can read and reply to.
    const disputeId = dispute.body.data.disputeId
    const thread = await apiRequest(app).get(`/api/disputes/${disputeId}`).auth(c.token)

    expect(thread.status, thread.text).toBe(200)
    expect(thread.body.data).toMatchObject({
      id: disputeId,
      orderId: null,
      rentalId,
      openedBy: 'client',
      category: 'damaged-or-defective',
      status: 'open',
    })
    expect(thread.body.data.messages[0].body).toBe('The hem was already loose at pickup.')

    const reply = await apiRequest(app)
      .post(`/api/disputes/${disputeId}/messages`)
      .auth(s.token)
      .send({ body: 'The hem was intact when it left us.' })

    expect(reply.status, reply.text).toBe(201)
    expect(reply.body.data.messages[1].party).toBe('provider')

    const outsider = await client()

    expect(
      (await apiRequest(app).get(`/api/disputes/${disputeId}`).auth(outsider.token)).status,
    ).toBe(403)

    // Seller dashboard sees the booking.
    const sellerBookings = await apiRequest(app).get('/api/me/seller/rental-bookings').auth(s.token)

    expect(sellerBookings.body.data.some((r: { id: string }) => r.id === rentalId)).toBe(true)

    // Renter's "My rentals" sees it too.
    const mine = await apiRequest(app).get('/api/me/rentals').auth(c.token)

    expect(mine.body.data.some((r: { id: string }) => r.id === rentalId)).toBe(true)
  })

  it('blocks deleting an item with active bookings, then allows it once clear', async () => {
    stubPaystack()
    const s = await seller()
    const c = await client()
    const created = await apiRequest(app)
      .post('/api/me/seller/rental-items')
      .auth(s.token)
      .send(itemPayload)
    const itemId = created.body.data.id

    const book = await apiRequest(app)
      .post('/api/me/rentals')
      .auth(c.token)
      .send({ itemId, startDate: isoIn(2), endDate: isoIn(3) })
    const rentalId = book.body.data.id

    await payAndConfirm(c.token, rentalId) // → confirmed (active)

    const blocked = await apiRequest(app)
      .delete(`/api/me/seller/rental-items/${itemId}`)
      .auth(s.token)

    expect(blocked.status).toBe(409)

    // Cancel isn't allowed once confirmed; take it through to completion instead.
    await apiRequest(app).post(`/api/me/rentals/${rentalId}/collect`).auth(c.token)
    await apiRequest(app).post(`/api/me/rentals/${rentalId}/return`).auth(c.token)
    await apiRequest(app)
      .post(`/api/me/seller/rental-bookings/${rentalId}/clean-return`)
      .auth(s.token)

    const ok = await apiRequest(app).delete(`/api/me/seller/rental-items/${itemId}`).auth(s.token)

    expect(ok.status, ok.text).toBe(200)
  })

  it('credits a completed rental fee (net of commission) to the seller balance', async () => {
    stubPaystack()
    const s = await seller()
    const c = await client()
    const created = await apiRequest(app)
      .post('/api/me/seller/rental-items')
      .auth(s.token)
      .send(itemPayload)
    const itemId = created.body.data.id

    // 3-day booking: fee = 8500 × 3 = 25500. Free seller rental rate 12% → net 22440.
    const book = await apiRequest(app)
      .post('/api/me/rentals')
      .auth(c.token)
      .send({ itemId, startDate: isoIn(2), endDate: isoIn(4) })
    const rentalId = book.body.data.id

    // While in-flight (confirmed) the fee sits in pending clearance.
    await payAndConfirm(c.token, rentalId)
    const midway = await apiRequest(app).get('/api/me/seller/balance').auth(s.token)

    expect(midway.status, midway.text).toBe(200)
    expect(midway.body.data).toMatchObject({ available: 0, pendingClearance: 22440 })

    // Drive to completed (clean return) → clears into lifetime/available.
    await apiRequest(app).post(`/api/me/rentals/${rentalId}/collect`).auth(c.token)
    await apiRequest(app).post(`/api/me/rentals/${rentalId}/return`).auth(c.token)
    await apiRequest(app)
      .post(`/api/me/seller/rental-bookings/${rentalId}/clean-return`)
      .auth(s.token)

    const settled = await apiRequest(app).get('/api/me/seller/balance').auth(s.token)

    expect(settled.body.data).toMatchObject({
      available: 22440,
      pendingClearance: 0,
      lifetime: 22440,
    })
  })

  it('rejects rental-item management from a non-seller', async () => {
    const c = await client()
    const res = await apiRequest(app)
      .post('/api/me/seller/rental-items')
      .auth(c.token)
      .send(itemPayload)

    expect(res.status).toBe(403)
  })
})
