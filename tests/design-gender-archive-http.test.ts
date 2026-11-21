import { afterEach, describe, expect, it } from 'vitest'

import { Design } from 'src/app/models/Design'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function tailor() {
  const user = await new User()
    .fill({
      firstName: 'Dee',
      lastName: `Signer ${randomUUID().slice(0, 8)}`,
      email: `dga-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

describe('Design targetGender + archive + views HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await Design.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('accepts targetGender, reconciles legacy audience, and counts non-owner views', async () => {
    const owner = await tailor()
    const viewer = await tailor()

    const created = await apiRequest(app)
      .post('/api/designs')
      .auth(owner.token)
      .send({ title: 'Tailored blazer', price: 45000, targetGender: 'male' })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.targetGender).toBe('male')
    expect(created.body.data.audience).toBe('men') // legacy field kept coherent
    expect(created.body.data.viewCount).toBe(0)
    expect(created.body.data.archived).toBe(false)
    const id = created.body.data.id

    // A non-owner view bumps the counter; the owner's own views don't.
    await apiRequest(app).get(`/api/designs/${id}`).auth(viewer.token).expect(200)
    await apiRequest(app).get(`/api/designs/${id}`).auth(owner.token).expect(200)
    const seen = await apiRequest(app).get(`/api/designs/${id}`).auth(viewer.token)

    expect(seen.body.data.viewCount).toBe(2)
  })

  it('hides archived designs from public discovery but keeps them for the owner', async () => {
    const owner = await tailor()
    const stranger = await tailor()

    const created = await apiRequest(app)
      .post('/api/designs')
      .auth(owner.token)
      .send({ title: 'Limited kaftan', price: 30000 })
    const id = created.body.data.id

    const archived = await apiRequest(app).post(`/api/designs/${id}/archive`).auth(owner.token)

    expect([200, 201], archived.text).toContain(archived.status)
    expect(archived.body.data.archived).toBe(true)

    // Public browse (a stranger scoping to the owner) excludes it.
    const publicList = await apiRequest(app)
      .get(`/api/designs?providerId=${owner.user.id}&perPage=100`)
      .auth(stranger.token)

    expect(publicList.body.data.map((d: { id: string }) => d.id)).not.toContain(id)

    // The owner viewing their own listings still sees it.
    const ownList = await apiRequest(app)
      .get(`/api/designs?providerId=${owner.user.id}&perPage=100`)
      .auth(owner.token)

    expect(ownList.body.data.map((d: { id: string }) => d.id)).toContain(id)

    // A stranger cannot archive someone else's design.
    const forbidden = await apiRequest(app)
      .post(`/api/designs/${id}/unarchive`)
      .auth(stranger.token)

    expect(forbidden.status).toBe(403)

    const restored = await apiRequest(app).post(`/api/designs/${id}/unarchive`).auth(owner.token)

    expect(restored.body.data.archived).toBe(false)
  })

  it('rejects a design tag already in use', async () => {
    const owner = await tailor()
    const other = await tailor()
    const tag = `DSN-TEST-${randomUUID().slice(0, 8)}`

    const first = await apiRequest(app)
      .post('/api/designs')
      .auth(owner.token)
      .send({ title: 'Kaftan', price: 30000, tag })

    expect(first.status, first.text).toBe(201)

    const duplicate = await apiRequest(app)
      .post('/api/designs')
      .auth(other.token)
      .send({ title: 'Kaftan copy', price: 30000, tag })

    expect(duplicate.status, duplicate.text).toBe(422)
    expect(duplicate.body.errors.tag).toBeDefined()

    const kept = await apiRequest(app)
      .put(`/api/designs/${first.body.data.id}`)
      .auth(owner.token)
      .send({ tag, price: 32000 })

    expect(kept.status, kept.text).toBeLessThan(300)
  })
})
