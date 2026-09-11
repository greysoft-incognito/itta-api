import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Measurement } from 'src/app/models/Measurement'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

/**
 * §8.aa — releasing a client's measurements to the tailor sewing for them.
 *
 * The promise is "only your booked tailor sees your measurements", so these
 * checks are about who is refused as much as who is served.
 */

const userIds: string[] = []
const jobIds: string[] = []
const requestIds: string[] = []
const measurementIds: string[] = []

async function makeUser(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Release',
      lastName: role,
      email: `release-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()
  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

afterEach(async () => {
  for (const id of requestIds.splice(0)) await DirectSewRequest.query().where({ id }).delete()
  for (const id of jobIds.splice(0)) await Job.query().where({ id }).delete()
  for (const id of measurementIds.splice(0)) await Measurement.query().where({ id }).delete()
  for (const id of userIds.splice(0)) {
    await ClientProfile.query().where({ userId: id }).delete()
    await TailorProfile.query().where({ userId: id }).delete()
    await User.query().where({ id }).delete()
  }
})

async function scenario(status: 'active' | 'completed' = 'active') {
  const client = await makeUser('client')
  const tailor = await makeUser('tailor')
  const clientProfile = await new ClientProfile().fill({ userId: client.model.id }).save()
  const tailorProfile = await new TailorProfile()
    .fill({ userId: tailor.model.id, username: 'release-tailoring' })
    .save()

  const measurement = await new Measurement()
    .fill({
      userId: client.model.id,
      label: 'Everyday',
      isDefault: true,
      unitPreference: 'cm',
      values: { neck: 38, waist: 82, sleeve: 60 },
      estimatedZones: { waist: 'low' },
    })
    .save()
  measurementIds.push(measurement.id)

  const order = await new Job()
    .fill({
      title: 'Agbada',
      status,
      clientId: clientProfile.id,
      providerId: tailorProfile.id,
      providerType: 'TailorProfile',
    })
    .save()
  jobIds.push(order.id)

  return { client, tailor, order, measurement }
}

describe('§8.aa measurement release', () => {
  it('gives the assigned tailor the values, with gaps and estimates marked', async () => {
    const { tailor, order } = await scenario()

    const res = await apiRequest(app)
      .get(`/api/orders/${order.id}/measurements`)
      .auth(tailor.token)

    expect(res.status).toBe(200)
    const body = res.body.data
    expect(body.source).toBe('live')
    expect(body.unit).toBe('cm')

    // Values arrive grouped the way the client wrote them.
    const torso = body.zones.find((group: { category: string }) => group.category === 'torso')
    expect(torso.values.neck).toBe(38)
    expect(torso.values.waist).toBe(82)

    // The tailor is told what is missing rather than left to infer it.
    expect(body.completion).toBeGreaterThan(0)
    expect(body.completion).toBeLessThan(100)
    expect(body.missingZones.length).toBeGreaterThan(0)
    expect(body.missingZones.some((zone: { key: string }) => zone.key === 'hip')).toBe(true)

    // And which numbers were estimated rather than measured — with how much
    // the estimator trusted them, which is the part a tailor acts on.
    expect(body.estimatedZones).toEqual(['waist'])
    expect(body.estimatedConfidence).toEqual({ waist: 'low' })
  })

  it('prefers the immutable snapshot when the order came from a direct request', async () => {
    const { client, tailor, order, measurement } = await scenario()
    const request = await new DirectSewRequest()
      .fill({
        clientId: client.model.id,
        providerId: tailor.model.id,
        designReference: { description: 'Agbada' },
        measurementProfileId: measurement.id,
        snapshotLabel: 'As agreed',
        snapshotValues: { neck: 39, waist: 83 },
        snapshotCompleteness: 8,
        fabricHandling: 'client-supplies',
        budgetKind: 'fixed',
        status: 'accepted',
        orderId: order.id,
      })
      .save()
    requestIds.push(request.id)

    const res = await apiRequest(app)
      .get(`/api/orders/${order.id}/measurements`)
      .auth(tailor.token)

    expect(res.status).toBe(200)
    expect(res.body.data.source).toBe('snapshot')
    expect(res.body.data.profileLabel).toBe('As agreed')
    const torso = res.body.data.zones.find(
      (group: { category: string }) => group.category === 'torso',
    )
    // The agreed numbers, not whatever the live profile says now.
    expect(torso.values.neck).toBe(39)
  })

  it('refuses a tailor who is not on the order', async () => {
    const { order } = await scenario()
    const stranger = await makeUser('tailor')
    await new TailorProfile().fill({ userId: stranger.model.id, username: 'someone-else' }).save()

    const res = await apiRequest(app)
      .get(`/api/orders/${order.id}/measurements`)
      .auth(stranger.token)

    expect(res.status).toBe(403)
  })

  it('refuses the client their own order read — this is a tailor-facing release', async () => {
    const { client, order } = await scenario()

    const res = await apiRequest(app)
      .get(`/api/orders/${order.id}/measurements`)
      .auth(client.token)

    expect(res.status).toBe(403)
  })

  it('expires the read when the order is no longer in progress', async () => {
    const { tailor, order } = await scenario('completed')

    const res = await apiRequest(app)
      .get(`/api/orders/${order.id}/measurements`)
      .auth(tailor.token)

    expect(res.status).toBe(403)
    expect(String(res.body.message)).toMatch(/in progress/i)
  })

  it('shows the client who currently holds their measurements', async () => {
    const { client, order } = await scenario()

    const res = await apiRequest(app)
      .get('/api/me/measurements/access')
      .auth(client.token)

    expect(res.status).toBe(200)
    const holders = res.body.data.holders
    expect(holders).toHaveLength(1)
    expect(holders[0].orderId).toBe(order.id)
    expect(holders[0].tailorName).toBe('release-tailoring')
  })

  it('drops a holder once the order closes, with no revoke call needed', async () => {
    const { client, order } = await scenario()
    await Job.query().where({ id: order.id }).update({ status: 'completed' })

    const res = await apiRequest(app)
      .get('/api/me/measurements/access')
      .auth(client.token)

    expect(res.status).toBe(200)
    expect(res.body.data.holders).toHaveLength(0)
  })

  it('gives a tailor coverage but no values before they accept', async () => {
    const { client, tailor, order, measurement } = await scenario()

    const request = await new DirectSewRequest()
      .fill({
        clientId: client.model.id,
        providerId: tailor.model.id,
        designReference: { description: 'Kaftan' },
        measurementProfileId: measurement.id,
        snapshotLabel: 'Everyday',
        snapshotValues: { neck: 38, waist: 82, sleeve: 60 },
        snapshotCompleteness: 12,
        fabricHandling: 'client-supplies',
        budgetKind: 'fixed',
        status: 'pending',
        orderId: order.id,
      })
      .save()
    requestIds.push(request.id)

    const res = await apiRequest(app)
      .get(`/api/tailor/inbox/${request.id}/measurements/summary`)
      .auth(tailor.token)

    expect(res.status, res.text).toBe(200)
    const body = res.body.data

    // Coverage per region is enough to judge feasibility...
    const torso = body.coverage.find((row: { category: string }) => row.category === 'torso')
    expect(torso.populated).toBe(2)
    expect(torso.total).toBe(10)
    expect(body.complete).toBe(false)
    expect(body.estimatedCount).toBe(1)

    // ...but not a single measurement leaves the client's hands before accept.
    expect(JSON.stringify(body)).not.toContain('82')
    expect(body.values).toBeUndefined()
    expect(body.zones).toBeUndefined()
  })

  it('refuses the request summary to a tailor it was not sent to', async () => {
    const { client, tailor, order, measurement } = await scenario()
    const stranger = await makeUser('tailor')

    const request = await new DirectSewRequest()
      .fill({
        clientId: client.model.id,
        providerId: tailor.model.id,
        designReference: { description: 'Kaftan' },
        measurementProfileId: measurement.id,
        snapshotValues: { neck: 38 },
        snapshotCompleteness: 4,
        fabricHandling: 'client-supplies',
        budgetKind: 'fixed',
        status: 'pending',
        orderId: order.id,
      })
      .save()
    requestIds.push(request.id)

    const res = await apiRequest(app)
      .get(`/api/tailor/inbox/${request.id}/measurements/summary`)
      .auth(stranger.token)

    expect(res.status).toBe(403)
  })
})
