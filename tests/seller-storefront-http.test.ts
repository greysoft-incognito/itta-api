import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { Follow } from 'src/app/models/Follow'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const tag = randomUUID().slice(0, 8)
const userIds: string[] = []
const productIds: string[] = []
let seller: SellerProfile
let sellerToken = ''
let buyerId = ''
let buyerToken = ''

async function makeUser(role: 'client' | 'seller'): Promise<User> {
  const user = await new User()
    .fill({
      firstName: role === 'seller' ? 'Tola' : 'Amina',
      lastName: `Sf${tag}`,
      email: `sf-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  return user
}

async function makeListing(userId: string, name: string) {
  const product = await new ReadyMadeProduct()
    .fill({ name, category: 'Agbada', price: 50000, sellerLocation: 'Lagos', soldCount: 0 })
    .save()

  await product.makeFashionId()
  productIds.push(product.id)

  return new MarketListing()
    .fill({
      userId,
      kind: 'ready-made',
      listableType: 'ReadyMadeProduct',
      listableId: product.id,
      name,
      category: 'Agbada',
      price: 50000,
      sellerLocation: 'Lagos',
      soldCount: 0,
    })
    .save()
}

describe('Seller storefront links + follows HTTP (§8.ad)', () => {
  beforeAll(async () => {
    const sellerUser = await makeUser('seller')

    seller = await new SellerProfile()
      .fill({ userId: sellerUser.id, businessName: `Tola Store ${tag}`, categories: [] })
      .save()
    sellerToken = (await auth.create(sellerUser)).token

    const buyer = await makeUser('client')

    buyerId = buyer.id
    buyerToken = (await auth.create(buyer)).token

    const other = await makeUser('seller')

    await makeListing(sellerUser.id, `Seller own ${tag}`)
    await makeListing(other.id, `Other seller ${tag}`)
  })

  afterAll(async () => {
    await Follow.query().where({ followerId: buyerId }).delete()
    for (const id of userIds) await MarketListing.query().where({ userId: id }).delete()
    for (const id of productIds) await ReadyMadeProduct.query().where({ id }).delete()
    await SellerProfile.query().where({ id: seller.id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
  })

  it('exposes the seller profile id on products and filters the marketplace by it', async () => {
    const all = await apiRequest(app).get(`/api/marketplace?search=${tag}`)

    expect(all.status, all.text).toBe(200)
    expect(all.body.data).toHaveLength(2)

    const own = all.body.data.find((p: { name: string }) => p.name === `Seller own ${tag}`)

    expect(own).toMatchObject({ sellerId: seller.id, sellerUsername: seller.username })

    const filtered = await apiRequest(app).get(
      `/api/marketplace?search=${tag}&sellerId=${seller.id}`,
    )

    expect(filtered.status, filtered.text).toBe(200)
    expect(filtered.body.data.map((p: { name: string }) => p.name)).toEqual([`Seller own ${tag}`])

    const unknown = await apiRequest(app).get(`/api/marketplace?search=${tag}&sellerId=nope`)

    expect(unknown.status, unknown.text).toBe(200)
    expect(unknown.body.data).toHaveLength(0)

    const show = await apiRequest(app).get(`/api/marketplace/${own.id}`)

    expect(show.body.data.sellerId).toBe(seller.id)
  })

  it('follows and unfollows a seller, reflected on the profile and following list', async () => {
    const follow = await apiRequest(app).post(`/api/sellers/${seller.id}/follow`).auth(buyerToken)

    expect([200, 201], follow.text).toContain(follow.status)
    expect(follow.body.data).toEqual({ following: true, followerCount: 1 })

    const again = await apiRequest(app).post(`/api/sellers/${seller.id}/follow`).auth(buyerToken)

    expect(again.body.data.followerCount).toBe(1)

    const profile = await apiRequest(app).get(`/api/sellers/${seller.id}`).auth(buyerToken)

    expect(profile.body.data).toMatchObject({ following: true, followerCount: 1 })

    const following = await apiRequest(app).get('/api/me/following?type=sellers').auth(buyerToken)

    expect(following.status, following.text).toBe(200)
    expect(following.body.data.map((s: { id: string }) => s.id)).toEqual([seller.id])

    const self = await apiRequest(app).post(`/api/sellers/${seller.id}/follow`).auth(sellerToken)

    expect(self.status).toBe(422)

    const unfollow = await apiRequest(app)
      .delete(`/api/sellers/${seller.id}/follow`)
      .auth(buyerToken)

    expect(unfollow.body.data).toEqual({ following: false, followerCount: 0 })

    const missing = await apiRequest(app)
      .post(`/api/sellers/${randomUUID()}/follow`)
      .auth(buyerToken)

    expect(missing.status).toBe(404)
  })
})
