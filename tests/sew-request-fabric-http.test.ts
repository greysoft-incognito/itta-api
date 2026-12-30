import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Fabric } from 'src/app/models/Fabric'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { payOrder } from './helpers/sew-order-payment'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const listingIds: string[] = []

async function user(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Ada',
      lastName: role,
      email: `srf-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  const profile =
    role === 'tailor'
      ? await new TailorProfile()
          .fill({ userId: model.id, specialisms: [], rating: 0, reviewCount: 0 })
          .save()
      : await new ClientProfile().fill({ userId: model.id }).save()

  await verifyKyc(model.id)

  return { model, profileId: profile.id, token: (await auth.create(model)).token }
}

async function fabricListing(sellerId: string, stock: number | null = null) {
  const fabric = await new Fabric()
    .fill({
      userId: sellerId,
      name: 'Royal lace',
      tag: `T-${randomUUID().slice(0, 8)}`,
      unit: 'yard',
      pricePerUnit: 4000,
      imageUrl: 'https://cdn.example.com/lace.jpg',
      stock,
      colorVariants: [{ id: 'blue', label: 'Royal blue', swatch: '#00f' }],
    })
    .save()
  const listing = await new MarketListing()
    .fill({
      userId: sellerId,
      kind: 'fabric',
      listableType: 'Fabric',
      listableId: fabric.id,
      name: 'Royal lace',
      price: 4000,
      soldCount: 0,
    })
    .save()

  listingIds.push(listing.id)

  return listing
}

function send(token: string, providerId: string, body: Record<string, unknown>) {
  return apiRequest(app)
    .post('/api/sew-requests')
    .auth(token)
    .send({
      providerId,
      designReference: { kind: 'description', description: 'Lace gown' },
      fabricHandling: 'market-purchase',
      budget: { kind: 'fixed', amount: 40000 },
      ...body,
    })
}

describe('Sew request marketplace fabric HTTP', () => {
  afterEach(async () => {
    for (const id of listingIds) {
      const listing = await MarketListing.query().find(id)

      if (!listing) continue
      await Fabric.query().where({ id: listing.listableId }).delete()
      await listing.delete()
    }

    for (const id of userIds) {
      await MarketplaceOrder.query().where({ buyerId: id }).delete()
      await DirectSewRequest.query().where({ clientId: id }).delete()
      await UserNotification.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    listingIds.length = userIds.length = 0
  })

  it('carries the picked fabric from the request to the paid order and its purchase', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const seller = await user('tailor')
    const listing = await fabricListing(seller.model.id)

    const created = await send(client.token, tailor.profileId, {
      fabric: { listingId: listing.id, quantity: 5, variantId: 'blue' },
    })
    const picked = {
      listingId: listing.id,
      name: 'Royal lace',
      imageUrl: 'https://cdn.example.com/lace.jpg',
      unitPrice: 4000,
      unit: 'yard',
      quantity: 5,
      variant: { id: 'blue', label: 'Royal blue' },
    }

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.fabric).toEqual(picked)

    const requestId = created.body.data.id
    const inbox = await apiRequest(app).get(`/api/tailor/inbox/${requestId}`).auth(tailor.token)

    expect(inbox.body.data.fabric).toEqual(picked)

    const accepted = await apiRequest(app)
      .patch(`/api/tailor/inbox/${requestId}/accept`)
      .auth(tailor.token)
    const orderId = accepted.body.data.orderId

    await payOrder(client.token, orderId)

    const notification = await UserNotification.query()
      .where({ userId: client.model.id, type: 'ORDER_PAID' })
      .first()

    expect(notification?.getAttribute('description')).toContain('Buy the fabric next')

    const detail = () => apiRequest(app).get(`/api/orders/${orderId}`).auth(client.token)

    expect((await detail()).body.data.directRequest).toEqual({
      id: requestId,
      fabricHandling: 'market-purchase',
      fabric: picked,
      fabricOrder: null,
    })

    const checkout = () =>
      apiRequest(app)
        .post('/api/checkout')
        .auth(client.token)
        .send({
          items: [{ listingId: listing.id, quantity: 5, variant: { id: 'blue' } }],
          shipToProviderId: tailor.profileId,
          sewRequestId: requestId,
        })
    const purchaseId = (await checkout()).body.data[0].id

    expect((await detail()).body.data.directRequest.fabricOrder).toEqual({
      id: purchaseId,
      status: 'pending_payment',
    })

    await MarketplaceOrder.query().where({ id: purchaseId }).update({ status: 'paid' })
    await checkout()

    // A paid purchase wins over a newer unpaid attempt.
    expect((await detail()).body.data.directRequest.fabricOrder).toEqual({
      id: purchaseId,
      status: 'paid',
    })

    await Job.query().where({ id: orderId }).delete()
  })

  it("ignores another buyer's purchase that names the request", async () => {
    const client = await user('client')
    const stranger = await user('client')
    const tailor = await user('tailor')
    const listing = await fabricListing(tailor.model.id)
    const created = await send(client.token, tailor.profileId, {
      fabric: { listingId: listing.id, quantity: 1 },
    })

    await apiRequest(app)
      .post('/api/checkout')
      .auth(stranger.token)
      .send({
        items: [{ listingId: listing.id, quantity: 1 }],
        shipToProviderId: tailor.profileId,
        sewRequestId: created.body.data.id,
      })
    const request = await DirectSewRequest.query().findOrFail(created.body.data.id)

    expect(await request.latestFabricOrder()).toBeNull()
  })

  it('refuses fabric that cannot be bought', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const listing = await fabricListing(tailor.model.id, 3)

    for (const fabric of [
      { listingId: randomUUID(), quantity: 1 },
      { listingId: listing.id, quantity: 0 },
      { listingId: listing.id, quantity: 4 },
      { listingId: listing.id, quantity: 1, variantId: 'red' },
    ]) {
      expect((await send(client.token, tailor.profileId, { fabric })).status).toBe(422)
    }

    await listing.fill({ takenDownAt: new Date() }).save()

    const takenDown = await send(client.token, tailor.profileId, {
      fabric: { listingId: listing.id, quantity: 1 },
    })

    expect(takenDown.status).toBe(422)
  })

  it('keeps fabric optional and only for marketplace purchases', async () => {
    const client = await user('client')
    const tailor = await user('tailor')
    const listing = await fabricListing(tailor.model.id)

    const without = await send(client.token, tailor.profileId, {})
    const own = await send(client.token, tailor.profileId, {
      fabricHandling: 'own-fabric',
      fabric: { listingId: listing.id, quantity: 1 },
    })

    expect(without.status, without.text).toBe(201)
    expect(without.body.data.fabric).toBeNull()
    expect(own.body.data.fabric).toBeNull()
  })
})
