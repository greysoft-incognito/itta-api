import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Stats',
      lastName: role,
      email: `stats-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await DirectSewRequest.query().where({ providerId: id }).delete()
    const tailor = await TailorProfile.query().where({ userId: id }).first()

    if (tailor) await Job.query().where({ providerId: tailor.id }).delete()
    await ClientProfile.query().where({ userId: id }).delete()
    await TailorProfile.query().where({ userId: id }).delete()
    await User.query().where({ id }).delete()
  }
})

describe('GET /me/tailor/stats', () => {
  it('counts active jobs and unanswered requests in the database', async () => {
    const client = await makeUser('client')
    const tailor = await makeUser('tailor')
    const clientProfile = await new ClientProfile().fill({ userId: client.model.id }).save()
    const tailorProfile = await new TailorProfile().fill({ userId: tailor.model.id }).save()

    for (const status of ['active', 'active', 'completed']) {
      await new Job()
        .fill({
          title: 'Kaftan',
          status,
          clientId: clientProfile.id,
          providerId: tailorProfile.id,
          providerType: 'TailorProfile',
        })
        .save()
    }

    // New, already replied to, and declined: only the first is "new".
    for (const extra of [
      { status: 'pending' },
      { status: 'pending', providerRepliedAt: new Date(), providerReplyMessage: 'Fabric?' },
      { status: 'declined' },
    ]) {
      await new DirectSewRequest()
        .fill({
          clientId: client.model.id,
          providerId: tailor.model.id,
          designReference: { description: 'Kaftan' },
          fabricHandling: 'client-supplies',
          budgetKind: 'fixed',
          ...extra,
        } as never)
        .save()
    }

    const res = await apiRequest(app).get('/api/me/tailor/stats').auth(tailor.token)

    expect(res.status, res.text).toBe(200)
    expect(res.body.data).toMatchObject({
      activeJobs: 2,
      newRequests: 1,
      designCount: 0,
      catalogCount: 0,
      followerCount: 0,
    })

    // Tailor-only.
    expect((await apiRequest(app).get('/api/me/tailor/stats').auth(client.token)).status).toBe(403)
  })
})
