import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const listingIds: string[] = []
const detailIds: string[] = []
const orderIds: string[] = []

async function makeUser(role: 'client' | 'tailor' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Mk',
      lastName: role,
      email: `mk-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

async function listing(sellerId: string) {
  const detail = await new Accessory()
    .fill({ name: `acc-${randomUUID()}`, price: 5000, stock: 5 } as never)
    .save()

  detailIds.push(detail.id)
  const model = await new MarketListing()
    .fill({
      userId: sellerId,
      kind: 'accessory',
      listableType: 'Accessory',
      listableId: detail.id,
      name: detail.getAttribute('name'),
      price: 5000,
      soldCount: 0,
    })
    .save()

  listingIds.push(model.id)

  return model
}

describe('Admin marketplace oversight HTTP', () => {
  afterEach(async () => {
    for (const id of orderIds) await MarketplaceOrder.query().where({ id }).delete()
    for (const id of listingIds) await MarketListing.query().where({ id }).delete()
    for (const id of detailIds) await Accessory.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    orderIds.length = listingIds.length = detailIds.length = userIds.length = 0
  })

  it('unpublishes a listing (hides it from the marketplace) then republishes', async () => {
    const admin = await makeUser('admin')
    const seller = await makeUser('tailor')
    const list = await listing(seller.model.id)

    const sellerListings = (status: string) =>
      apiRequest(app)
        .get(`/api/admin/listings?sellerId=${seller.model.id}&status=${status}`)
        .auth(admin.token)

    // published: public detail resolves; admin sees it under "published"
    expect((await apiRequest(app).get(`/api/marketplace/${list.id}`)).status).toBe(200)
    expect(
      (await sellerListings('published')).body.data.some((l: { id: string }) => l.id === list.id),
    ).toBe(true)

    // unpublish → public detail 404; admin moves it to "unpublished"
    const down = await apiRequest(app)
      .post(`/api/admin/listings/${list.id}/unpublish`)
      .auth(admin.token)
      .send({})

    expect([200, 201]).toContain(down.status)
    expect((await apiRequest(app).get(`/api/marketplace/${list.id}`)).status).toBe(404)
    expect(
      (await sellerListings('published')).body.data.some((l: { id: string }) => l.id === list.id),
    ).toBe(false)
    expect(
      (await sellerListings('unpublished')).body.data.some((l: { id: string }) => l.id === list.id),
    ).toBe(true)

    // republish → public detail resolves again
    const up = await apiRequest(app)
      .post(`/api/admin/listings/${list.id}/publish`)
      .auth(admin.token)
      .send({})

    expect([200, 201]).toContain(up.status)
    expect((await apiRequest(app).get(`/api/marketplace/${list.id}`)).status).toBe(200)
  })

  it('inspects any marketplace order', async () => {
    const admin = await makeUser('admin')
    const buyer = await makeUser('client')
    const seller = await makeUser('tailor')
    const order = await new MarketplaceOrder()
      .fill({
        buyerId: buyer.model.id,
        sellerId: seller.model.id,
        total: 5000,
        subtotal: 5000,
        shippingFee: 0,
        currency: 'NGN',
        status: 'paid',
        fulfilmentStatus: 'processing',
      })
      .save()

    orderIds.push(order.id)

    const list = await apiRequest(app)
      .get('/api/admin/marketplace-orders?status=paid')
      .auth(admin.token)

    expect(list.status, list.text).toBe(200)
    expect(list.body.data.some((o: { id: string }) => o.id === order.id)).toBe(true)

    const detail = await apiRequest(app)
      .get(`/api/admin/marketplace-orders/${order.id}`)
      .auth(admin.token)

    expect(detail.status, detail.text).toBe(200)
    expect(detail.body.data).toMatchObject({ id: order.id, status: 'paid' })
    expect(detail.body.data).toHaveProperty('refundStatus')
  })

  it('gates oversight on marketplace.manage', async () => {
    const member = await makeUser('client')

    expect((await apiRequest(app).get('/api/admin/listings').auth(member.token)).status).toBe(403)
    expect(
      (await apiRequest(app).get('/api/admin/marketplace-orders').auth(member.token)).status,
    ).toBe(403)
  })
})
