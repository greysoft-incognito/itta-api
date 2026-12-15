import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'
import { randomUUID } from 'node:crypto'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { TailorPayout } from 'src/app/models/TailorPayout'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const H = 'X-Itta-Profile'

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Cu',
      lastName: role,
      email: `cu-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  await verifyKyc(model.id)

  return { model, token: (await auth.create(model)).token }
}

describe('Curator role & per-profile sessions (Phase 15B/C)', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    clearPaystack()
    for (const id of userIds) {
      const profiles = (await TailorProfile.query().where({ userId: id }).get()).all()

      for (const profile of profiles) await Job.query().where({ providerId: profile.id }).delete()
      await TailorPayout.query().where({ tailorId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('admin provisions a curator who can then own many tailor profiles', async () => {
    const admin = await makeUser('admin')
    const u = await makeUser('client')

    // Admin grants curator → flag set + a default client profile created.
    const grant = await apiRequest(app)
      .post(`/api/admin/users/${u.model.id}/curator`)
      .auth(admin.token)
      .send({})

    expect([200, 201], grant.text).toContain(grant.status)
    expect(Boolean((await User.query().find(u.model.id))?.getAttribute('isCurator'))).toBe(true)
    expect(await ClientProfile.query().where({ userId: u.model.id }).first()).toBeTruthy()

    // Curator creates TWO tailor profiles — both succeed (relaxed cardinality).
    const a = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'Studio A' })
    const b = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'Studio B' })

    expect(a.status, a.text).toBe(201)
    expect(b.status, b.text).toBe(201)
    const tailorA = a.body.data.id
    const tailorB = b.body.data.id

    expect(tailorA).not.toBe(tailorB)

    // The profiles list shows both tailors + the client, and flags the curator.
    const list = await apiRequest(app).get('/api/me/profiles').auth(u.token)
    const tailorCount = list.body.data.filter((p: { role: string }) => p.role === 'tailor').length

    expect(tailorCount).toBe(2)
    expect(list.body.isCurator).toBe(true)
  })

  it('caps a non-curator at one tailor profile', async () => {
    const u = await makeUser('client')
    const first = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'Solo' })

    expect(first.status, first.text).toBe(201)
    const second = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'Dup' })

    expect(second.status).toBe(409)
  })

  it('lets a curator run payouts per profile, isolated across the studios they manage', async () => {
    stubPaystack()
    const admin = await makeUser('admin')
    const u = await makeUser('client')

    await apiRequest(app).post(`/api/admin/users/${u.model.id}/curator`).auth(admin.token).send({})

    const a = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'A' })
    const b = await apiRequest(app)
      .post('/api/me/profiles')
      .auth(u.token)
      .send({ role: 'tailor', bio: 'B' })
    const tailorA = a.body.data.id
    const tailorB = b.body.data.id

    await verifyKyc(u.model.id)

    // Each studio earns on its own completed jobs (net of the Free plan’s 15% commission).
    await new Job()
      .fill({
        title: 'Job A',
        status: 'completed',
        providerType: 'TailorProfile',
        providerId: tailorA,
        price: 100000,
        durationDays: 7,
        paidAt: new Date(),
      })
      .save()
    await new Job()
      .fill({
        title: 'Job B',
        status: 'completed',
        providerType: 'TailorProfile',
        providerId: tailorB,
        price: 50000,
        durationDays: 7,
        paidAt: new Date(),
      })
      .save()

    // Acting as studio A (header), the curator sets a payout account and withdraws —
    // allowed now: the profile is their own, not associated with another account.
    const setAcct = await apiRequest(app)
      .post('/api/me/tailor/payout-account')
      .auth(u.token)
      .set(H, tailorA)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'Studio A' })

    expect([200, 201], setAcct.text).toContain(setAcct.status)

    const balA = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, tailorA)

    expect(balA.body.data.available).toBe(85000)

    const payout = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(u.token)
      .set(H, tailorA)
      .send({ amount: 50000 })

    expect(payout.status, payout.text).toBe(201)

    // Studio A's available drops by the reservation…
    const balAafter = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(u.token)
      .set(H, tailorA)

    expect(balAafter.body.data.available).toBe(35000)

    // …but studio B is untouched — the ledger is keyed per profile, not per user.
    const balB = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, tailorB)

    expect(balB.body.data.available).toBe(42500)
  })
})
