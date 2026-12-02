import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Design } from 'src/app/models/Design'
import { Follow } from 'src/app/models/Follow'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { SewRequest } from 'src/app/models/SewRequest'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { UserPreference } from 'src/app/models/UserPreference'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const term = `quillon${randomUUID().slice(0, 6)}`
const userIds: string[] = []
const created: { productId?: string; listingId?: string } = {}
const ids: Record<string, string> = {}

async function makeUser(role: string, firstName: string): Promise<User> {
  const user = await new User()
    .fill({
      firstName,
      lastName: term,
      email: `site-search-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  return user
}

function idsOf(body: { data: { id: string }[] }) {
  return body.data.map((item) => item.id)
}

describe('Site search HTTP', () => {
  beforeAll(async () => {
    const tailor = await makeUser('tailor', 'Tola')
    const tailorProfile = await new TailorProfile()
      .fill({ userId: tailor.id, specialisms: [], rating: 0, reviewCount: 0 })
      .save()

    ids.tailor = tailorProfile.id

    const seller = await makeUser('seller', 'Sade')
    const sellerProfile = await new SellerProfile()
      .fill({ userId: seller.id, businessName: `Hub ${term}` })
      .save()

    ids.seller = sellerProfile.id

    const client = await makeUser('client', 'Chidi')

    await new ClientProfile().fill({ userId: client.id }).save()
    ids.client = client.id

    const privateTailor = await makeUser('tailor', 'Priya')
    const privateProfile = await new TailorProfile()
      .fill({ userId: privateTailor.id, specialisms: [], rating: 0, reviewCount: 0 })
      .save()

    await new UserPreference()
      .fill({ userId: privateTailor.id, profileVisibility: 'followers' })
      .save()
    ids.privateTailor = privateProfile.id

    const suspended = await makeUser('client', 'Sola')

    await new ClientProfile().fill({ userId: suspended.id }).save()
    await suspended.fill({ suspendedAt: new Date() }).save()
    ids.suspendedClient = suspended.id

    const follower = await makeUser('client', 'Femi')

    await new ClientProfile().fill({ userId: follower.id }).save()
    await new Follow()
      .fill({
        followerId: follower.id,
        followableType: 'TailorProfile',
        followableId: ids.privateTailor,
      })
      .save()
    ids.followerToken = (await auth.create(follower)).token

    const design = await new Design()
      .fill({ userId: tailor.id, title: `Gown ${term}`, price: 90000, targetGender: 'female' })
      .save()

    ids.design = design.id

    const archived = await new Design()
      .fill({ userId: tailor.id, title: `Old ${term}`, price: 90000, archived: true })
      .save()

    ids.archivedDesign = archived.id

    const product = await new ReadyMadeProduct()
      .fill({ name: `Agbada ${term}`, category: 'Agbada', price: 145000 })
      .save()

    created.productId = product.id

    const listing = await new MarketListing()
      .fill({
        userId: seller.id,
        kind: 'ready-made',
        listableType: 'ReadyMadeProduct',
        listableId: product.id,
        name: `Agbada ${term}`,
        category: 'Agbada',
        price: 145000,
      })
      .save()

    created.listingId = listing.id
    ids.product = listing.id

    const post = await new SewRequest()
      .fill({
        userId: client.id,
        body: `Need a ${term} set.`,
        tags: [],
        budgetKind: 'open',
        status: 'open',
      })
      .save()

    ids.post = post.id
  })

  afterAll(async () => {
    if (created.listingId) await MarketListing.query().where({ id: created.listingId }).delete()

    if (created.productId) await ReadyMadeProduct.query().where({ id: created.productId }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
  })

  it('returns every type grouped, each with its own pagination meta', async () => {
    const res = await apiRequest(app).get(`/api/search?q=${term}`)

    expect(res.status, res.text).toBe(200)
    expect(Object.keys(res.body.data).sort()).toEqual(
      ['clients', 'designs', 'posts', 'products', 'sellers', 'tailors'].sort(),
    )
    expect(idsOf(res.body.data.tailors)).toContain(ids.tailor)
    expect(idsOf(res.body.data.sellers)).toContain(ids.seller)
    expect(idsOf(res.body.data.clients)).toContain(ids.client)
    expect(idsOf(res.body.data.designs)).toContain(ids.design)
    expect(idsOf(res.body.data.products)).toContain(ids.product)
    expect(idsOf(res.body.data.posts)).toContain(ids.post)
    expect(res.body.data.tailors.meta.total).toBeGreaterThanOrEqual(1)
  })

  it('leaves out archived designs, suspended accounts and followers-only profiles', async () => {
    const res = await apiRequest(app).get(`/api/search?q=${term}`)

    expect(idsOf(res.body.data.designs)).not.toContain(ids.archivedDesign)
    expect(idsOf(res.body.data.clients)).not.toContain(ids.suspendedClient)
    expect(idsOf(res.body.data.tailors)).not.toContain(ids.privateTailor)
  })

  it('shows a followers-only profile to its followers', async () => {
    const res = await apiRequest(app)
      .get(`/api/search?q=${term}&types=tailors`)
      .auth(ids.followerToken)

    expect(res.status, res.text).toBe(200)
    expect(idsOf(res.body.data.tailors)).toContain(ids.privateTailor)
  })

  it('narrows to the requested types and pages them', async () => {
    const res = await apiRequest(app).get(`/api/search?q=${term}&types=designs,bogus&perPage=1`)

    expect(res.status, res.text).toBe(200)
    expect(Object.keys(res.body.data)).toEqual(['designs'])
    expect(res.body.data.designs.data).toHaveLength(1)
    expect(res.body.data.designs.meta.per_page).toBe(1)
  })

  it('matches a seller by business name and a tailor by handle', async () => {
    const tailor = await TailorProfile.query().find(ids.tailor)
    const byHandle = await apiRequest(app).get(`/api/search?q=${tailor!.username}&types=tailors`)
    const byBusiness = await apiRequest(app).get(`/api/search?q=Hub ${term}&types=sellers`)

    expect(idsOf(byHandle.body.data.tailors)).toContain(ids.tailor)
    expect(idsOf(byBusiness.body.data.sellers)).toContain(ids.seller)
  })

  it('keeps content aimed at the requested audience', async () => {
    const male = await apiRequest(app).get(`/api/search?q=${term}&types=designs&gender=male`)
    const female = await apiRequest(app).get(`/api/search?q=${term}&types=designs&gender=female`)

    expect(idsOf(male.body.data.designs)).not.toContain(ids.design)
    expect(idsOf(female.body.data.designs)).toContain(ids.design)
  })

  it('rejects an empty search', async () => {
    const res = await apiRequest(app).get('/api/search?q=%20')

    expect(res.status).toBe(422)
  })
})
