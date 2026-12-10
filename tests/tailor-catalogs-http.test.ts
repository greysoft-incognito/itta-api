import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { Catalog } from 'src/app/models/Catalog'
import { Hash } from '@arkstack/common'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

async function makeTailor() {
  const user = await new User()
    .fill({
      firstName: 'Cat',
      lastName: `Owner ${randomUUID().slice(0, 8)}`,
      email: `tailor-catalogs-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)

  const profile = await new TailorProfile()
    .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
    .save()

  return { user, profile, token: (await auth.create(user)).token }
}

describe('GET /tailors/:tailor/catalogs', () => {
  afterEach(async () => {
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
  })

  it("lists the tailor's public catalogs by profile id", async () => {
    const { user, profile } = await makeTailor()

    await new Catalog().fill({ userId: user.id, name: 'Bridal', visibility: 'public' }).save()
    await new Catalog()
      .fill({ userId: user.id, name: 'Old', visibility: 'public', archived: true })
      .save()

    const res = await apiRequest(app).get(`/api/tailors/${profile.id}/catalogs`)

    expect(res.status, res.text).toBe(200)
    expect(res.body.data.map((c: { name: string }) => c.name)).toEqual(['Bridal'])
    expect(res.body.meta.total).toBe(1)
  })

  it('includes archived catalogs for the owner', async () => {
    const { user, profile, token } = await makeTailor()

    await new Catalog().fill({ userId: user.id, name: 'Bridal', visibility: 'public' }).save()
    await new Catalog()
      .fill({ userId: user.id, name: 'Old', visibility: 'public', archived: true })
      .save()

    const res = await apiRequest(app).get(`/api/tailors/${profile.id}/catalogs`).auth(token)

    expect(res.status, res.text).toBe(200)
    expect(res.body.data).toHaveLength(2)
  })

  it('returns 404 for an unknown tailor', async () => {
    const res = await apiRequest(app).get(`/api/tailors/${randomUUID()}/catalogs`)

    expect(res.status, res.text).toBe(404)
  })
})
