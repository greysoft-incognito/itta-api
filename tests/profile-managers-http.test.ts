import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'
import { randomUUID } from 'node:crypto'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { ProfileManager } from 'src/app/models/ProfileManager'
import { TailorPayout } from 'src/app/models/TailorPayout'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { verifyKyc } from './helpers/kyc'

const userIds: string[] = []
const H = 'X-Itta-Profile'

async function makeUser(role: 'client' | 'admin' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Pm',
      lastName: role,
      email: `pm-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  await verifyKyc(model.id)

  return { model, token: (await auth.create(model)).token }
}

/** An owner: a tailor User + their tailor profile, with a completed job worth `price`. */
async function tailorOwner(price = 100000) {
  const { model, token } = await makeUser('tailor')
  const profile = await new TailorProfile().fill({ userId: model.id }).save()

  await new Job()
    .fill({
      title: 'Bespoke',
      status: 'completed',
      providerType: 'TailorProfile',
      providerId: profile.id,
      price,
      durationDays: 7,
      paidAt: new Date(),
    })
    .save()

  await verifyKyc(model.id)

  return { model, token, profile }
}

async function provisionCurator(adminToken: string) {
  const { model, token } = await makeUser('client')
  const grant = await apiRequest(app)
    .post(`/api/admin/users/${model.id}/curator`)
    .auth(adminToken)
    .send({})

  expect([200, 201], grant.text).toContain(grant.status)
  const curationCode = grant.body.curationCode as string

  expect(curationCode).toMatch(/^CUR-/)

  return { model, token, curationCode }
}

describe('Profile-management grants (Phase 15D)', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    clearPaystack()
    for (const id of userIds) {
      const profiles = (await TailorProfile.query().where({ userId: id }).get()).all()

      for (const p of profiles) await Job.query().where({ providerId: p.id }).delete()
      await ProfileManager.query().where({ managerUserId: id }).delete()
      await TailorPayout.query().where({ tailorId: id }).delete()
      await TailorProfile.query().where({ userId: id }).delete()
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('admin assigns a profile to a curator with payout scope; payouts settle to the owner', async () => {
    stubPaystack()
    const admin = await makeUser('admin')
    const curator = await provisionCurator(admin.token)
    const owner = await tailorOwner()

    const assign = await apiRequest(app)
      .post(`/api/admin/users/${curator.model.id}/managed-profiles`)
      .auth(admin.token)
      .send({
        profileType: 'TailorProfile',
        profileId: owner.profile.id,
        scope: ['catalog', 'orders', 'payouts'],
      })

    expect(assign.status, assign.text).toBe(201)

    // Acting as the managed profile, the curator sees the owner's balance…
    const balance = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(curator.token)
      .set(H, owner.profile.id)

    expect(balance.status, balance.text).toBe(200)
    expect(balance.body.data.available).toBe(85000)

    // …sets a payout account (allowed — scope has payouts)…
    const acct = await apiRequest(app)
      .post('/api/me/tailor/payout-account')
      .auth(curator.token)
      .set(H, owner.profile.id)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'Owner Studio' })

    expect([200, 201], acct.text).toContain(acct.status)

    // …and requests a payout. The money belongs to the OWNER, not the curator.
    const payout = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(curator.token)
      .set(H, owner.profile.id)
      .send({ amount: 50000 })

    expect(payout.status, payout.text).toBe(201)

    const record = await TailorPayout.query().find(payout.body.data.id)

    expect(record?.getAttribute('tailorId')).toBe(owner.model.id)
    expect(record?.getAttribute('tailorProfileId')).toBe(owner.profile.id)

    // The reservation debits the owner's profile balance.
    const after = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(curator.token)
      .set(H, owner.profile.id)

    expect(after.body.data.available).toBe(35000)
  })

  it('lists a curator’s managed profiles with their scope and owner', async () => {
    const admin = await makeUser('admin')
    const curator = await provisionCurator(admin.token)
    const owner = await tailorOwner()

    await apiRequest(app)
      .post(`/api/admin/users/${curator.model.id}/managed-profiles`)
      .auth(admin.token)
      .send({
        profileType: 'TailorProfile',
        profileId: owner.profile.id,
        scope: ['catalog', 'payouts'],
      })

    const res = await apiRequest(app).get('/api/me/managed-profiles').auth(curator.token)

    expect(res.status, res.text).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.data[0]).toMatchObject({
      id: owner.profile.id,
      profileType: 'TailorProfile',
      role: 'tailor',
      scope: ['catalog', 'payouts'],
      owner: { id: owner.model.id },
    })

    // A non-curator (no grants) gets an empty list.
    const empty = await apiRequest(app)
      .get('/api/me/managed-profiles')
      .auth(owner.token)
      .set(H, owner.profile.id)

    expect(empty.status, empty.text).toBe(200)
    expect(empty.body.data).toHaveLength(0)
  })

  it('a grant without payout scope allows management but blocks payout actions', async () => {
    stubPaystack()
    const admin = await makeUser('admin')
    const curator = await provisionCurator(admin.token)
    const owner = await tailorOwner()

    const assign = await apiRequest(app)
      .post(`/api/admin/users/${curator.model.id}/managed-profiles`)
      .auth(admin.token)
      .send({
        profileType: 'TailorProfile',
        profileId: owner.profile.id,
        scope: ['catalog', 'orders'],
      })

    expect(assign.status, assign.text).toBe(201)

    // Management surface (balance) is viewable…
    const balance = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(curator.token)
      .set(H, owner.profile.id)

    expect(balance.status, balance.text).toBe(200)

    // …but payout-class actions are blocked without the payouts scope.
    const acct = await apiRequest(app)
      .post('/api/me/tailor/payout-account')
      .auth(curator.token)
      .set(H, owner.profile.id)
      .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'X' })

    expect(acct.status).toBe(403)

    const payout = await apiRequest(app)
      .post('/api/me/tailor/payouts')
      .auth(curator.token)
      .set(H, owner.profile.id)
      .send({ amount: 1000 })

    expect(payout.status).toBe(403)
  })

  it('an owner delegates their profile to a curator and can revoke it', async () => {
    const admin = await makeUser('admin')
    const curator = await provisionCurator(admin.token)
    const owner = await tailorOwner()

    // Owner delegates by the curator's shared code (acting as their own profile).
    const delegate = await apiRequest(app)
      .post('/api/me/tailor/managers')
      .auth(owner.token)
      .set(H, owner.profile.id)
      .send({ curationCode: curator.curationCode, scope: ['catalog'] })

    expect(delegate.status, delegate.text).toBe(201)

    // The curator can now act as the delegated profile.
    const acting = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(curator.token)
      .set(H, owner.profile.id)

    expect(acting.status, acting.text).toBe(200)

    // Owner revokes; the curator loses access (no longer resolves as a tailor → 403).
    const revoke = await apiRequest(app)
      .delete(`/api/me/tailor/managers/${curator.model.id}`)
      .auth(owner.token)
      .set(H, owner.profile.id)

    expect(revoke.status, revoke.text).toBe(200)

    const afterRevoke = await apiRequest(app)
      .get('/api/me/tailor/balance')
      .auth(curator.token)
      .set(H, owner.profile.id)

    expect(afterRevoke.status).toBe(403)
  })

  it('only a curator can be assigned or delegated; a manager cannot re-delegate', async () => {
    const admin = await makeUser('admin')
    const curator = await provisionCurator(admin.token)
    const owner = await tailorOwner()
    const plain = await makeUser('client') // not a curator

    // Admin cannot assign to a non-curator.
    const badAssign = await apiRequest(app)
      .post(`/api/admin/users/${plain.model.id}/managed-profiles`)
      .auth(admin.token)
      .send({ profileType: 'TailorProfile', profileId: owner.profile.id, scope: ['catalog'] })

    expect(badAssign.status).toBe(422)

    // Owner cannot delegate to an unknown code (non-curators have none).
    const badDelegate = await apiRequest(app)
      .post('/api/me/tailor/managers')
      .auth(owner.token)
      .set(H, owner.profile.id)
      .send({ curationCode: 'CUR-NOPE12', scope: ['catalog'] })

    expect(badDelegate.status).toBe(404)

    // A curator who only MANAGES a profile cannot re-delegate it (owner-only).
    await apiRequest(app)
      .post(`/api/admin/users/${curator.model.id}/managed-profiles`)
      .auth(admin.token)
      .send({ profileType: 'TailorProfile', profileId: owner.profile.id, scope: ['catalog'] })
    const reDelegate = await apiRequest(app)
      .post('/api/me/tailor/managers')
      .auth(curator.token)
      .set(H, owner.profile.id)
      .send({ curationCode: curator.curationCode, scope: ['catalog'] })

    expect(reDelegate.status).toBe(403)
  })
})
