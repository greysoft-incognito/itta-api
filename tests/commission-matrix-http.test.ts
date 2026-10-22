import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Address } from 'src/app/models/Address'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { Setting } from 'src/app/models/Setting'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const listingIds: string[] = []

async function makeUser(role: 'client' | 'admin' | 'seller') {
  const model = await new User()
    .fill({
      firstName: 'Comm',
      lastName: role,
      email: `comm-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

async function listing(sellerId: string, price: number) {
  const detail = await new Accessory()
    .fill({ name: `acc-${randomUUID()}`, price, stock: 100 } as never)
    .save()
  const model = await new MarketListing()
    .fill({
      userId: sellerId,
      kind: 'accessory',
      listableType: 'Accessory',
      listableId: detail.id,
      name: detail.getAttribute('name'),
      price,
      soldCount: 0,
    })
    .save()

  listingIds.push(model.id)

  return { listingId: model.id, detailId: detail.id }
}

describe('Commission settings HTTP', () => {
  afterEach(async () => {
    await Setting.query().whereLike('key', 'commission_bps:%').delete()
    for (const id of listingIds) {
      const l = await MarketListing.query().find(id)

      if (!l) continue
      await Accessory.query().where({ id: l.listableId }).delete()
      await l.delete()
    }
    for (const id of userIds) {
      await MarketplaceOrder.query().where({ buyerId: id }).delete()
      await Address.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    listingIds.length = userIds.length = 0
  })

  it('exposes the default provider rates by kind and zero buyer fees', async () => {
    const admin = await makeUser('admin')

    const res = await apiRequest(app).get('/api/admin/settings/commissions').auth(admin.token)

    expect(res.status, res.text).toBe(200)
    // 2026 pricing defaults: sew jobs 15%, marketplace 12%, fabric 10%, rentals 12%.
    expect(res.body.data.defaults).toEqual({
      sew_job: 1500,
      marketplace: 1200,
      fabric: 1000,
      rental: 1200,
    })
    // Providers pay commission; buyers pay nothing on top by default.
    expect(res.body.data.buyerFees).toEqual({ client: 0, tailor: 0, seller: 0, curator: 0 })
  })

  it('updates defaults and buyer fees via PUT, validating every cell first', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    const put = await apiRequest(app)
      .put('/api/admin/settings/commissions')
      .auth(admin.token)
      .send({ defaults: { fabric: 800 }, buyerFees: { client: 250 } })

    expect(put.status, put.text).toBe(200)
    expect(put.body.data.defaults.fabric).toBe(800)
    expect(put.body.data.buyerFees.client).toBe(250)

    // Unknown kind or out-of-range value → 422, and nothing is applied.
    const bad = await apiRequest(app)
      .put('/api/admin/settings/commissions')
      .auth(admin.token)
      .send({ defaults: { gift: 100, fabric: 500 } })

    expect(bad.status).toBe(422)

    const oor = await apiRequest(app)
      .put('/api/admin/settings/commissions')
      .auth(admin.token)
      .send({ buyerFees: { client: 99999 } })

    expect(oor.status).toBe(422)

    const get = await apiRequest(app).get('/api/admin/settings/commissions').auth(admin.token)

    expect(get.body.data.defaults.fabric).toBe(800)

    // Non-admin is gated.
    expect(
      (await apiRequest(app).get('/api/admin/settings/commissions').auth(member.token)).status,
    ).toBe(403)
  })

  it('charges the buyer-side commission on checkout by the buyer account type', async () => {
    const buyer = await makeUser('client')
    const seller = await makeUser('seller')
    const a = await listing(seller.model.id, 5000)
    const address = await new Address()
      .fill({
        userId: buyer.model.id,
        line1: '1 Marina',
        city: 'Lagos',
        state: 'Lagos',
        isDefault: true,
      })
      .save()

    // Default client:buy = 0 → no buyer commission.
    const free = await apiRequest(app)
      .post('/api/checkout')
      .auth(buyer.token)
      .send({ addressId: address.id, items: [{ listingId: a.listingId, quantity: 2 }] })

    expect([200, 201]).toContain(free.status)
    expect(free.body.data[0]).toMatchObject({ subtotal: 10000, buyerCommission: 0, total: 10000 })

    // Set client buy-side commission to 2.5% (250 bps).
    await new Setting().fill({ key: 'commission_bps:client:buy', value: '250' }).save()

    const charged = await apiRequest(app)
      .post('/api/checkout')
      .auth(buyer.token)
      .send({ addressId: address.id, items: [{ listingId: a.listingId, quantity: 2 }] })

    expect([200, 201]).toContain(charged.status)
    // 10000 subtotal + 2.5% = 250 commission → 10250 total.
    expect(charged.body.data[0]).toMatchObject({
      subtotal: 10000,
      buyerCommission: 250,
      total: 10250,
    })
  })
})
