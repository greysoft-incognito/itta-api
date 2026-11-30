import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const listingIds: string[] = []

async function makeUser(role: 'client' | 'tailor' | 'seller') {
  const user = await new User()
    .fill({
      firstName: 'Tunde',
      lastName: 'Seller',
      email: `listing-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)
  if (role === 'seller')
    await new SellerProfile().fill({ userId: user.id, businessName: 'Tunde Stores' }).save()

  await verifyKyc(user.id)

  return { user, token: (await auth.create(user)).token }
}

describe('Marketplace listing CRUD HTTP', () => {
  afterEach(async () => {
    for (const id of listingIds) {
      const listing = await MarketListing.query().find(id)

      if (listing) {
        await ReadyMadeProduct.query().where({ id: listing.listableId }).delete()
        await Accessory.query().where({ id: listing.listableId }).delete()
        await listing.delete()
      }
    }
    for (const id of userIds) {
      await SellerProfile.query().where({ userId: id }).delete()
      await (await User.query().find(id))?.delete()
    }
    listingIds.length = userIds.length = 0
  })

  it('lets a seller create, read, update and delete a ready-made listing', async () => {
    const { token } = await makeUser('seller')

    const created = await apiRequest(app)
      .post('/api/me/seller/products')
      .auth(token)
      .send({
        kind: 'ready-made',
        name: 'Ankara Two-Piece',
        category: 'women',
        price: 145000,
        sizes: ['S', 'M', 'L'],
        sellerLocation: 'Lagos',
        imageUrl: 'https://img/1.jpg',
        images: ['https://img/1.jpg'],
      })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.kind).toBe('ready-made')
    expect(created.body.data.name).toBe('Ankara Two-Piece')
    expect(created.body.data.price).toBe(145000)
    expect(created.body.data.sizes).toEqual(['S', 'M', 'L'])
    expect(created.body.data.fashionId).toBeTruthy()
    expect(created.body.data.soldCount).toBe(0)
    const id = created.body.data.id

    listingIds.push(id)

    // public detail route resolves the same listing
    const shown = await apiRequest(app).get(`/api/marketplace/${id}`)

    expect(shown.status).toBe(200)
    expect(shown.body.data.name).toBe('Ankara Two-Piece')

    // it surfaces in the marketplace index
    const index = await apiRequest(app).get(
      '/api/marketplace?kind=ready-made&search=Ankara Two-Piece',
    )

    expect(index.body.data.some((p: { id: string }) => p.id === id)).toBe(true)

    // the seller sees it in their own products index
    const mine = await apiRequest(app).get('/api/me/seller/products').auth(token)

    expect(mine.status).toBe(200)
    expect(mine.body.data.some((p: { id: string }) => p.id === id)).toBe(true)

    // update keeps the denormalized index columns in sync
    const updated = await apiRequest(app).patch(`/api/me/seller/products/${id}`).auth(token).send({
      name: 'Ankara Two-Piece (Deluxe)',
      price: 160000,
    })

    expect(updated.status, updated.text).toBe(202)
    expect(updated.body.code).toBe(202)
    expect(updated.body.data.name).toBe('Ankara Two-Piece (Deluxe)')
    expect(updated.body.data.price).toBe(160000)
    // a partial update leaves untouched fields alone
    expect(updated.body.data.sellerLocation).toBe('Lagos')
    expect(updated.body.data.sizes).toEqual(['S', 'M', 'L'])
    const reindex = await apiRequest(app).get('/api/marketplace?search=Deluxe')

    expect(reindex.body.data.some((p: { id: string }) => p.id === id)).toBe(true)

    // delete removes both the listing and its detail
    const removed = await apiRequest(app).delete(`/api/me/seller/products/${id}`).auth(token)

    expect(removed.status).toBe(204)
    expect(await MarketListing.query().find(id)).toBeNull()
    const gone = await apiRequest(app).get(`/api/marketplace/${id}`)

    expect(gone.status).toBe(404)
  })

  it('creates an accessory listing and rejects non-sellers', async () => {
    const { token: sellerToken } = await makeUser('seller')
    const { token: tailorToken } = await makeUser('tailor')
    const { token: clientToken } = await makeUser('client')

    const created = await apiRequest(app).post('/api/me/seller/products').auth(sellerToken).send({
      kind: 'accessory',
      name: 'Beaded Clutch',
      category: 'bags',
      price: 38000,
      sellerLocation: 'Abuja',
    })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.kind).toBe('accessory')
    listingIds.push(created.body.data.id)

    // Only sellers manage listings now — tailors and clients are rejected.
    for (const token of [tailorToken, clientToken]) {
      const forbidden = await apiRequest(app).post('/api/me/seller/products').auth(token).send({
        kind: 'accessory',
        name: 'Nope',
        price: 1000,
      })

      expect(forbidden.status).toBe(403)
    }

    const unauthenticated = await apiRequest(app).post('/api/me/seller/products').send({
      kind: 'accessory',
      name: 'Nope',
      price: 1000,
    })

    expect(unauthenticated.status).toBe(401)
  })

  it('rejects an unsupported listing kind', async () => {
    const { token } = await makeUser('seller')

    const response = await apiRequest(app).post('/api/me/seller/products').auth(token).send({
      kind: 'fabric',
      name: 'Adire',
      price: 5000,
    })

    expect(response.status).toBe(422)
  })

  it('stores whether the listing shows its sold count and rating', async () => {
    const { token } = await makeUser('seller')

    const created = await apiRequest(app).post('/api/me/seller/products').auth(token).send({
      kind: 'accessory',
      name: 'Beaded Clutch',
      price: 12000,
      images: ['https://img/clutch.jpg'],
    })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.showSocialProof).toBe(true)
    const id = created.body.data.id

    listingIds.push(id)

    const hidden = await apiRequest(app)
      .patch(`/api/me/seller/products/${id}`)
      .auth(token)
      .send({ showSocialProof: false })

    expect(hidden.status, hidden.text).toBe(202)
    expect(hidden.body.data.showSocialProof).toBe(false)
    expect(hidden.body.data.name).toBe('Beaded Clutch')

    const shown = await apiRequest(app).get(`/api/marketplace/${id}`)

    expect(shown.body.data.showSocialProof).toBe(false)
  })
})
