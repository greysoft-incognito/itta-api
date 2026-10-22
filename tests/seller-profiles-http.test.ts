import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function clientUser() {
  const model = await new User()
    .fill({
      firstName: 'Sell',
      lastName: 'Er',
      email: `se-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(model.id)
  await model.clientProfile().with('user').make().save()

  return { token: (await auth.create(model)).token, model }
}

async function sellerUser() {
  const model = await new User()
    .fill({
      firstName: 'Shop',
      lastName: 'Owner',
      email: `so-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'seller',
    })
    .save()

  userIds.push(model.id)
  const profile = await new SellerProfile()
    .fill({ userId: model.id, businessName: 'Aso Oke Hub' })
    .save()

  return { token: (await auth.create(model)).token, model, profile }
}

describe('Seller account type HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await ClientProfile.query().where({ userId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await SellerProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('lets a seller edit their store details, keeping handles unique', async () => {
    const other = await sellerUser()
    const { token, profile } = await sellerUser()
    const handle = `store${randomUUID().slice(0, 8)}`

    const res = await apiRequest(app)
      .put('/api/me/profile')
      .auth(token)
      .send({
        businessName: 'Kano Prints',
        username: handle,
        bio: 'Hand-dyed adire',
        categories: ['Fabrics'],
      })

    expect(res.status, res.text).toBe(202)

    const saved = await SellerProfile.query().where({ id: profile.id }).firstOrFail()

    expect(saved.businessName).toBe('Kano Prints')
    expect(saved.username).toBe(handle)
    expect(saved.categories).toEqual(['Fabrics'])

    const taken = await apiRequest(app)
      .put('/api/me/profile')
      .auth(other.token)
      .send({ username: handle })

    expect(taken.status).toBe(422)
  })

  it('links a seller profile, lists it, and switches active', async () => {
    const { token } = await clientUser()

    const created = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(token)
      .send({
        role: 'seller',
        businessName: 'Lagos Looms',
        location: 'Lagos',
        categories: ['Fabrics'],
      })

    expect([200, 201], created.text).toContain(created.status)
    expect(created.body.data).toMatchObject({ role: 'seller', businessName: 'Lagos Looms' })

    const list = await apiRequest(app).get('/api/me/profiles').auth(token)

    expect(list.body.data.map((p: { role: string }) => p.role).sort()).toEqual(['client', 'seller'])

    const switched = await apiRequest(app)
      .post('/api/me/profiles/switch')
      .auth(token)
      .send({ role: 'seller' })

    expect(switched.body.data.activeRole).toBe('seller')

    // Serializing the active seller profile must not 409 (ProfileResource
    // handles the seller role, not just client/tailor).
    const profile = await apiRequest(app)
      .get('/api/me/profile')
      .auth(token)
      .set('X-Itta-Profile', created.body.data.id)

    expect(profile.status, profile.text).toBe(200)
    expect(profile.body.data).toMatchObject({ role: 'seller', businessName: 'Lagos Looms' })
  })

  it('requires a business name for a seller profile', async () => {
    const { token } = await clientUser()
    const res = await apiRequest(app).post('/api/me/profiles').auth(token).send({ role: 'seller' })

    expect(res.status).toBe(422)
  })

  it('exposes public seller index, detail, stats, and reviews', async () => {
    const { profile } = await sellerUser()

    // perPage high enough that the assertion doesn't depend on the new
    // seller landing on the first page of an accumulating index.
    const index = await apiRequest(app).get('/api/sellers?perPage=100')

    expect(index.status).toBe(200)
    expect(index.body.data.some((s: { id: string }) => s.id === profile.id)).toBe(true)

    const detail = await apiRequest(app).get(`/api/sellers/${profile.id}`)

    expect(detail.status).toBe(200)
    expect(detail.body.data).toMatchObject({
      id: profile.id,
      role: 'seller',
      businessName: 'Aso Oke Hub',
    })

    const stats = await apiRequest(app).get(`/api/sellers/${profile.id}/stats`)

    expect(stats.status).toBe(200)
    expect(stats.body.data).toHaveProperty('ratingBreakdown')

    const reviews = await apiRequest(app).get(`/api/sellers/${profile.id}/reviews`)

    expect(reviews.status).toBe(200)
    expect(reviews.body.data).toMatchObject({ ratingCount: 0, ratingAverage: 0 })
  })
})
