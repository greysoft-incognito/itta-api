import { afterEach, describe, expect, it } from 'vitest'

import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Measurement } from 'src/app/models/Measurement'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { grantEntitlement } from 'src/app/support/entitlements'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function client() {
  const user = await new User()
    .fill({
      firstName: 'Bola',
      lastName: 'Client',
      email: `mprof-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()

  userIds.push(user.id)

  return { user, token: (await auth.create(user)).token }
}

describe('Measurement profiles HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await Measurement.query().where({ userId: id }).delete()
      await Entitlement.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('limits a Free client to one profile; Premium lifts the cap', async () => {
    const { user, token } = await client()
    const create = (label: string) =>
      apiRequest(app).post('/api/measurements').auth(token).send({ label })

    expect((await create('Current')).status).toBe(201)

    const blocked = await create('Formal')

    expect(blocked.status).toBe(403)
    expect(blocked.body).toMatchObject({
      reason: 'plan_limit',
      feature: 'measurement_profiles',
      limit: 1,
    })

    await grantEntitlement(user.id, 'itta_plus')

    expect((await create('Formal')).status).toBe(201)
  })

  it('manages a client profile lifecycle with a single default', async () => {
    const { user, token } = await client()

    // Several profiles need an upgraded plan (Free keeps one).
    await grantEntitlement(user.id, 'itta_plus')

    // first profile becomes the default automatically
    const first = await apiRequest(app)
      .post('/api/measurements')
      .auth(token)
      .send({ label: 'Current' })

    expect(first.status, first.text).toBe(201)
    expect(first.body.data.isDefault).toBe(true)
    expect(first.body.data.clientId).toBeTruthy()
    expect(first.body.data.unitPreference).toBe('cm')
    expect(first.body.data.completeness).toBe(0)
    const firstId = first.body.data.id

    // a second profile is not default
    const second = await apiRequest(app)
      .post('/api/measurements')
      .auth(token)
      .send({ label: 'Formal', unitPreference: 'in' })

    expect(second.body.data.isDefault).toBe(false)
    expect(second.body.data.unitPreference).toBe('in')
    const secondId = second.body.data.id

    // Zones arrive batched per body region (the current frontend shape),
    // resubmitting the whole map each time.
    const zones = await apiRequest(app)
      .patch(`/api/measurements/${firstId}/zones`)
      .auth(token)
      .send({
        measurements: [
          { category: 'torso', values: { shoulder: 43, bust: 92, waist: 74 } },
          { category: 'arms', values: { sleeve: 61 } },
        ],
      })

    expect(zones.status, zones.text).toBe(200)
    expect(zones.body.data.values).toMatchObject({ shoulder: 43, bust: 92, waist: 74, sleeve: 61 })
    expect(zones.body.data.completeness).toBe(15) // 4 of 26 zones

    // a later batch merges into the stored values rather than replacing them
    const merged = await apiRequest(app)
      .patch(`/api/measurements/${firstId}/zones`)
      .auth(token)
      .send({ measurements: [{ category: 'legs', values: { inseam: 80 } }] })

    expect(merged.body.data.values).toMatchObject({ shoulder: 43, inseam: 80 })

    // out-of-range zone is rejected
    const bad = await apiRequest(app)
      .patch(`/api/measurements/${firstId}/zones`)
      .auth(token)
      .send({ measurements: [{ category: 'torso', values: { waist: 5 } }] })

    expect(bad.status).toBe(422)

    // promote the second profile; the first is demoted
    const promote = await apiRequest(app).patch(`/api/measurements/${secondId}/default`).auth(token)

    expect(promote.status).toBe(200)
    const list = await apiRequest(app).get('/api/measurements').auth(token)
    const byId = Object.fromEntries(
      list.body.data.map((p: { id: string; isDefault: boolean }) => [p.id, p.isDefault]),
    )

    expect(byId[secondId]).toBe(true)
    expect(byId[firstId]).toBe(false)
    expect(list.body.data[0].id).toBe(secondId) // default first

    // delete the default; the other is promoted
    const removed = await apiRequest(app).delete(`/api/measurements/${secondId}`).auth(token)

    expect(removed.status).toBe(204)
    const after = await apiRequest(app).get('/api/measurements').auth(token)

    expect(after.body.data).toHaveLength(1)
    expect(after.body.data[0].id).toBe(firstId)
    expect(after.body.data[0].isDefault).toBe(true)
  })

  it("forbids access to another client's profile", async () => {
    const { token: owner } = await client()
    const { token: intruder } = await client()

    const created = await apiRequest(app)
      .post('/api/measurements')
      .auth(owner)
      .send({ label: 'Mine' })
    const id = created.body.data.id

    const forbidden = await apiRequest(app).get(`/api/measurements/${id}`).auth(intruder)

    expect(forbidden.status).toBe(403)
  })

  it('records per-zone provenance and replaces it only where restated (§8.n)', async () => {
    const { token } = await client()
    const created = await apiRequest(app)
      .post('/api/measurements')
      .auth(token)
      .send({ label: 'Scan' })
    const id = created.body.data.id

    // The scan flow sends a confidence map alongside the values.
    const scanned = await apiRequest(app)
      .patch(`/api/measurements/${id}/zones`)
      .auth(token)
      .send({
        measurements: [{ category: 'torso', values: { bust: 92, waist: 74 } }],
        estimated: { bust: 'high', waist: 'low' },
      })

    expect(scanned.status, scanned.text).toBe(200)
    expect(scanned.body.data.estimated).toEqual({ bust: 'high', waist: 'low' })
    expect(scanned.body.data.estimatedZones.sort()).toEqual(['bust', 'waist'])

    // Restating a zone WITHOUT the flag means the user measured it — the
    // estimate marker drops, and the zone this write never mentioned keeps its.
    const confirmed = await apiRequest(app)
      .patch(`/api/measurements/${id}/zones`)
      .auth(token)
      .send({ measurements: [{ category: 'torso', values: { bust: 93 } }] })

    expect(confirmed.status).toBe(200)
    expect(confirmed.body.data.estimated).toEqual({ waist: 'low' })
    expect(confirmed.body.data.values.bust).toBe(93)
  })

  it('accepts a bare zone-key list as low confidence, for older clients', async () => {
    const { token } = await client()
    const created = await apiRequest(app)
      .post('/api/measurements')
      .auth(token)
      .send({ label: 'Old' })
    const id = created.body.data.id

    const res = await apiRequest(app)
      .patch(`/api/measurements/${id}/zones`)
      .auth(token)
      .send({
        measurements: [{ category: 'torso', values: { hip: 96 } }],
        estimated: ['hip'],
      })

    expect(res.status, res.text).toBe(200)
    expect(res.body.data.estimated).toEqual({ hip: 'low' })
  })
})
