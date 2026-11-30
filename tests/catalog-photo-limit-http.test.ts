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
      lastName: `Photos ${randomUUID().slice(0, 8)}`,
      email: `catalog-photos-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)
  await new TailorProfile()
    .fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 })
    .save()

  return (await auth.create(user)).token
}

const ids = (count: number) => Array.from({ length: count }, () => randomUUID())

describe('catalog photo limit', () => {
  afterEach(async () => {
    for (const id of userIds) await User.query().where({ id }).delete()
    userIds.length = 0
  })

  it('refuses more photos than the limit on create', async () => {
    const token = await makeTailor()

    const res = await apiRequest(app)
      .post('/api/catalogs')
      .auth(token)
      .send({ name: 'Too many', previewSwatches: ids(Catalog.PHOTO_LIMIT + 1) })

    expect(res.status, res.text).toBe(422)
  })

  it('refuses more photos than the limit on update', async () => {
    const token = await makeTailor()

    const created = await apiRequest(app)
      .post('/api/catalogs')
      .auth(token)
      .send({ name: 'Mine' })

    expect(created.status, created.text).toBe(201)

    const res = await apiRequest(app)
      .put(`/api/catalogs/${created.body.data.id}`)
      .auth(token)
      .send({ previewSwatches: ids(Catalog.PHOTO_LIMIT + 1) })

    expect(res.status, res.text).toBe(422)
  })
})
