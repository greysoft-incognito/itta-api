import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeSeller() {
  const user = await new User()
    .fill({
      firstName: 'Fola',
      lastName: 'Fabrics',
      email: `fabric-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'seller',
    })
    .save()

  userIds.push(user.id)
  await new SellerProfile().fill({ userId: user.id, businessName: 'Fola Fabrics' }).save()

  return { token: (await auth.create(user)).token }
}

describe('Fabric CRUD HTTP', () => {
  afterEach(async () => {
    // Loaded lazily: a top-level import initializes Fabric before its traits.
    const { Fabric } = await import('src/app/models/Fabric')

    for (const id of userIds) {
      await Fabric.query().where({ userId: id }).delete()
      await SellerProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('lets the owner delete a fabric and refuses anyone else', async () => {
    const owner = await makeSeller()
    const other = await makeSeller()

    const created = await apiRequest(app)
      .post('/api/fabrics')
      .auth(owner.token)
      .send({ name: 'Indigo Adire', tag: 'Adire', pricePerUnit: 2500 })

    expect(created.status, created.text).toBe(201)
    const id = created.body.data.id

    const forbidden = await apiRequest(app).delete(`/api/fabrics/${id}`).auth(other.token)

    expect(forbidden.status).toBe(403)

    const removed = await apiRequest(app).delete(`/api/fabrics/${id}`).auth(owner.token)

    expect(removed.status, removed.text).toBe(204)

    const gone = await apiRequest(app).get(`/api/fabrics/${id}`)

    expect(gone.status).toBe(404)
  })

  it('generates a tag when none is sent and rejects a tag already in use', async () => {
    const seller = await makeSeller()
    const other = await makeSeller()
    const tag = `FAB-TEST-${randomUUID().slice(0, 8)}`

    const generated = await apiRequest(app)
      .post('/api/fabrics')
      .auth(seller.token)
      .send({ name: 'Plain Guinea', pricePerUnit: 1800 })

    expect(generated.status, generated.text).toBe(201)
    expect(generated.body.data.tag).toMatch(/^FAB-[0-9A-F]{10}$/)

    const first = await apiRequest(app)
      .post('/api/fabrics')
      .auth(seller.token)
      .send({ name: 'Indigo Adire', tag, pricePerUnit: 2500 })

    expect(first.status, first.text).toBe(201)

    const duplicate = await apiRequest(app)
      .post('/api/fabrics')
      .auth(other.token)
      .send({ name: 'Another Adire', tag, pricePerUnit: 2600 })

    expect(duplicate.status, duplicate.text).toBe(422)
    expect(duplicate.body.errors.tag).toBeDefined()

    const taken = await apiRequest(app)
      .put(`/api/fabrics/${generated.body.data.id}`)
      .auth(seller.token)
      .send({ tag })

    expect(taken.status, taken.text).toBe(422)

    const kept = await apiRequest(app)
      .put(`/api/fabrics/${first.body.data.id}`)
      .auth(seller.token)
      .send({ tag, pricePerUnit: 2700 })

    expect(kept.status, kept.text).toBe(202)
    expect(kept.body.data.tag).toBe(tag)

    const blank = await apiRequest(app)
      .put(`/api/fabrics/${first.body.data.id}`)
      .auth(seller.token)
      .send({ tag: null })

    expect(blank.status, blank.text).toBe(202)
    expect(blank.body.data.tag).toBe(tag)
  })
})
