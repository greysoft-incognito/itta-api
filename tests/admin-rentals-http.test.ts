import { afterEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'

import { Hash } from '@arkstack/common'
import { Rental } from 'src/app/models/Rental'
import { RentalItem } from 'src/app/models/RentalItem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const userIds: string[] = []
const itemIds: string[] = []
const rentalIds: string[] = []

async function makeUser(role: 'client' | 'seller' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Ad',
      lastName: role,
      email: `ar-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

async function rentalItem(sellerId: string) {
  const item = await new RentalItem()
    .fill({
      fashionId: `ITT-RNT-${randomUUID().slice(0, 8).toUpperCase()}`,
      sellerId,
      sellerName: 'Bridal Treasures NG',
      sellerLocation: 'Lagos',
      name: `Tiara ${randomUUID().slice(0, 6)}`,
      description: 'A handcrafted pearl tiara for the aisle.',
      category: 'accessory',
      swatch: 'linear-gradient(135deg, #f8f0e3, #d9c08e)',
      pricePerDay: 8_500,
      deposit: 45_000,
      minDays: 1,
      maxDays: 7,
      published: true,
    })
    .save()

  itemIds.push(item.id)

  return item
}

async function booking(item: RentalItem, clientId: string) {
  const rental = await new Rental()
    .fill({
      fashionId: `ITT-RBK-${randomUUID().slice(0, 8).toUpperCase()}`,
      itemId: item.id,
      clientId,
      sellerId: item.sellerId,
      itemSnapshot: {
        name: item.name,
        swatch: item.swatch,
        pricePerDay: 8_500,
        deposit: 45_000,
        category: 'accessory',
      },
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      rentalFee: 17_000,
      deposit: 45_000,
      total: 62_000,
      currency: 'NGN',
      status: 'confirmed',
    })
    .save()

  rentalIds.push(rental.id)

  return rental
}

describe('Admin rentals oversight HTTP', () => {
  afterEach(async () => {
    for (const id of rentalIds) await Rental.query().where({ id }).delete()
    for (const id of itemIds) await RentalItem.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    rentalIds.length = itemIds.length = userIds.length = 0
  })

  it('unpublishes an item (hides it from the public catalog) then republishes', async () => {
    const admin = await makeUser('admin')
    const seller = await makeUser('seller')
    const item = await rentalItem(seller.model.id)

    const sellerItems = (status: string) =>
      apiRequest(app)
        .get(`/api/admin/rental-items?sellerId=${seller.model.id}&status=${status}`)
        .auth(admin.token)

    // Published: public detail resolves; admin sees it under "published".
    expect((await apiRequest(app).get(`/api/rentals/${item.id}`)).status).toBe(200)
    expect(
      (await sellerItems('published')).body.data.some((i: { id: string }) => i.id === item.id),
    ).toBe(true)

    // Unpublish → public detail 404; admin moves it to "unpublished".
    const down = await apiRequest(app)
      .post(`/api/admin/rental-items/${item.id}/unpublish`)
      .auth(admin.token)
      .send({})

    expect([200, 201], down.text).toContain(down.status)
    expect((await apiRequest(app).get(`/api/rentals/${item.id}`)).status).toBe(404)
    expect(
      (await sellerItems('unpublished')).body.data.some((i: { id: string }) => i.id === item.id),
    ).toBe(true)

    // Republish → public detail resolves again.
    const up = await apiRequest(app)
      .post(`/api/admin/rental-items/${item.id}/publish`)
      .auth(admin.token)
      .send({})

    expect([200, 201], up.text).toContain(up.status)
    expect((await apiRequest(app).get(`/api/rentals/${item.id}`)).status).toBe(200)
  })

  it('inspects an item with its bookings, and lists/inspects bookings', async () => {
    const admin = await makeUser('admin')
    const seller = await makeUser('seller')
    const buyer = await makeUser('client')
    const item = await rentalItem(seller.model.id)
    const rental = await booking(item, buyer.model.id)

    // Item detail carries its bookings.
    const detail = await apiRequest(app).get(`/api/admin/rental-items/${item.id}`).auth(admin.token)

    expect(detail.status, detail.text).toBe(200)
    expect(detail.body.data).toMatchObject({ id: item.id, published: true })
    expect(detail.body.data.bookings.some((b: { id: string }) => b.id === rental.id)).toBe(true)

    // Bookings list (filtered by status) + single booking inspect.
    const list = await apiRequest(app)
      .get('/api/admin/rental-bookings?status=confirmed')
      .auth(admin.token)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data.some((b: { id: string }) => b.id === rental.id)).toBe(true)

    const one = await apiRequest(app)
      .get(`/api/admin/rental-bookings/${rental.id}`)
      .auth(admin.token)

    expect(one.body.data).toMatchObject({ id: rental.id, status: 'confirmed', total: 62_000 })
  })

  it('gates oversight on marketplace.manage', async () => {
    const member = await makeUser('client')

    expect((await apiRequest(app).get('/api/admin/rental-items').auth(member.token)).status).toBe(
      403,
    )
    expect(
      (await apiRequest(app).get('/api/admin/rental-bookings').auth(member.token)).status,
    ).toBe(403)
  })
})
