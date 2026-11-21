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
})
