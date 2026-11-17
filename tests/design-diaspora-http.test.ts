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
      firstName: 'Dia',
      lastName: `Spora ${randomUUID().slice(0, 8)}`,
      email: `dsp-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'tailor',
    })
    .save()

  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

async function create(token: string, body: Record<string, unknown>) {
  const res = await apiRequest(app)
    .post('/api/designs')
    .auth(token)
    .send({ title: 'Wool coat', price: 90000, ...body })

  expect(res.status, res.text).toBe(201)

  return res.body.data
}

describe('Design diaspora tags HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await Design.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('stores the tags, defaults a listed design to all-season and clears the season when unlisted', async () => {
    const owner = await tailor()

    const plain = await create(owner.token, {})

    expect(plain.diaspora).toBe(false)
    expect(plain.season).toBeNull()

    const listed = await create(owner.token, { diaspora: true })

    expect(listed.diaspora).toBe(true)
    expect(listed.season).toBe('all-season')

    const winter = await apiRequest(app)
      .put(`/api/designs/${listed.id}`)
      .auth(owner.token)
      .send({ season: 'winter' })

    expect(winter.status, winter.text).toBe(202)
    expect(winter.body.data.diaspora).toBe(true)
    expect(winter.body.data.season).toBe('winter')

    const off = await apiRequest(app)
      .put(`/api/designs/${listed.id}`)
      .auth(owner.token)
      .send({ diaspora: false, season: null })

    expect(off.body.data.diaspora).toBe(false)
    expect(off.body.data.season).toBeNull()

    await apiRequest(app)
      .post('/api/designs')
      .auth(owner.token)
      .send({ title: 'Bad', price: 100, diaspora: true, season: 'monsoon' })
      .expect(422)
  })

  it('filters the catalogue by diaspora and season, including all-season pieces', async () => {
    const owner = await tailor()
    const winter = await create(owner.token, { diaspora: true, season: 'winter' })
    const summer = await create(owner.token, { diaspora: true, season: 'summer' })
    const any = await create(owner.token, { diaspora: true, season: 'all-season' })
    const local = await create(owner.token, {})

    const ids = async (query: string) => {
      const res = await apiRequest(app).get(`/api/designs?providerId=${owner.user.id}&${query}`)

      expect(res.status, res.text).toBe(200)

      return (res.body.data as { id: string }[]).map((d) => d.id).sort()
    }

    expect(await ids('diaspora=true')).toEqual([winter.id, summer.id, any.id].sort())
    expect(await ids('diaspora=true&season=winter')).toEqual([winter.id, any.id].sort())
    expect(await ids('diaspora=true&season=summer')).toEqual([summer.id, any.id].sort())
    expect(await ids('perPage=50')).toContain(local.id)
  })
})
