import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { KycVerification } from 'src/app/models/KycVerification'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const profileIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const user = await new User()
    .fill({
      firstName: 'Ky',
      lastName: role,
      email: `kyc-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  let profileId: string | null = null

  if (role === 'client') {
    const p = await new ClientProfile().fill({ userId: user.id }).save()

    profileId = p.id
    profileIds.push(p.id)
  }

  return { user, profileId, token: (await auth.create(user)).token }
}

/**
 * Seed a KYC profile awaiting manual admin review. In the provider flow this state
 * arises when a session's decision is `requires_review`; the admin queue then acts on
 * the profile record directly.
 */
async function seedPendingKyc(profileId: string) {
  return new KycProfile()
    .fill({
      ownerType: 'ClientProfile',
      ownerId: profileId,
      tier: 0 as never,
      status: 'pending',
      ninStatus: 'pending',
      legalName: 'Ada Obi',
      dateOfBirth: '1995-05-05',
      nin: '12345678901',
      phone: '08012345678',
      selfieUrl: 'https://cdn.test/selfie.jpg',
      submittedAt: new Date().toISOString(),
    } as never)
    .save()
}

describe('Admin KYC review queue HTTP', () => {
  afterEach(async () => {
    for (const pid of profileIds)
      await KycProfile.query().where({ ownerType: 'ClientProfile', ownerId: pid }).delete()
    for (const id of userIds) {
      await ClientProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    profileIds.length = userIds.length = 0
  })

  it('lists a pending submission, then an admin approves it', async () => {
    const member = await makeUser('client')
    const admin = await makeUser('admin')

    await seedPendingKyc(member.profileId!)

    const queue = await apiRequest(app).get('/api/admin/kyc?status=pending').auth(admin.token)

    expect(queue.status, queue.text).toBe(200)
    const entry = queue.body.data.find((k: { ownerId: string }) => k.ownerId === member.profileId)

    expect(entry).toBeDefined()

    const approve = await apiRequest(app)
      .post(`/api/admin/kyc/${entry.id}/approve`)
      .auth(admin.token)
      .send({})

    expect([200, 201]).toContain(approve.status)
    expect(approve.body.data).toMatchObject({ tier: 1, status: 'verified' })

    const me = await apiRequest(app).get('/api/me/kyc').auth(member.token)

    expect(me.body.data).toMatchObject({ tier: 1, status: 'verified' })
  })

  it('shows the owner’s verification sessions on the detail', async () => {
    const member = await makeUser('client')
    const admin = await makeUser('admin')
    const kyc = await seedPendingKyc(member.profileId!)

    await new KycVerification()
      .fill(
        KycVerification.providerSessionPayload({
          userId: member.user.id,
          step: 'identity',
          vendorData: member.user.id,
          callback: 'https://x/cb',
          session: {
            provider: 'local',
            providerSessionId: `local-identity-${kyc.id}`,
            sessionToken: 'tok',
            verificationUrl: null,
            status: 'in_progress',
          },
        }) as never,
      )
      .save()

    const detail = await apiRequest(app).get(`/api/admin/kyc/${kyc.id}`).auth(admin.token)

    expect(detail.status, detail.text).toBe(200)
    expect(detail.body.data.sessions).toEqual([
      expect.objectContaining({
        step: 'identity',
        provider: 'local',
        providerSessionId: `local-identity-${kyc.id}`,
        // The built-in demo provider has no page to link to.
        providerUrl: null,
      }),
    ])
    // The demo provider keeps no images; a real one's are fetched fresh on each view.
    expect(detail.body.data.media).toEqual({
      selfie: null,
      documentFront: null,
      documentBack: null,
      proofOfAddress: null,
    })
  })

  it('refuses to approve or reject a submission that isn’t awaiting review', async () => {
    const member = await makeUser('client')
    const admin = await makeUser('admin')
    const kyc = await seedPendingKyc(member.profileId!)

    await kyc
      .fill({ status: 'verified', tier: 1 as never, verifiedAt: new Date().toISOString() })
      .save()

    const approve = await apiRequest(app)
      .post(`/api/admin/kyc/${kyc.id}/approve`)
      .auth(admin.token)
      .send({ tier: 2 })

    expect(approve.status).toBe(409)
    expect(approve.body.message).toBe('This submission isn’t awaiting review.')

    const reject = await apiRequest(app)
      .post(`/api/admin/kyc/${kyc.id}/reject`)
      .auth(admin.token)
      .send({ reason: 'Blurry' })

    expect(reject.status).toBe(409)

    // The verified record is untouched.
    const after = await KycProfile.query().where({ id: kyc.id }).firstOrFail()

    expect(after.status).toBe('verified')
    expect(Number(after.tier)).toBe(1)
  })

  it('groups the queue by person, and lists all of their records on the detail', async () => {
    const member = await makeUser('client')
    const admin = await makeUser('admin')
    const pending = await seedPendingKyc(member.profileId!)
    // The same person's tailor profile, already verified.
    const tailor = await new TailorProfile()
      .fill({ userId: member.user.id, specialisms: [], rating: 0, reviewCount: 0 })
      .save()
    const verified = await new KycProfile()
      .fill({
        ownerType: 'TailorProfile',
        ownerId: tailor.id,
        tier: 1 as never,
        status: 'verified',
        submittedAt: new Date(Date.now() - 60_000).toISOString(),
        verifiedAt: new Date().toISOString(),
      } as never)
      .save()

    try {
      const people = await apiRequest(app)
        .get('/api/admin/kyc/people?status=pending&perPage=100')
        .auth(admin.token)

      expect(people.status, people.text).toBe(200)
      const person = people.body.data.find((p: { userId: string }) => p.userId === member.user.id)

      // One row for the person, not one per profile; it opens the pending record.
      expect(person).toMatchObject({ records: 2, pending: 1, kycId: pending.id, name: 'Ky client' })
      expect(people.body.meta.total).toBeGreaterThanOrEqual(1)

      // A person with nothing rejected isn't listed under "rejected".
      const rejected = await apiRequest(app)
        .get('/api/admin/kyc/people?status=rejected&perPage=100')
        .auth(admin.token)

      expect(rejected.body.data.some((p: { userId: string }) => p.userId === member.user.id)).toBe(
        false,
      )

      const detail = await apiRequest(app).get(`/api/admin/kyc/${pending.id}`).auth(admin.token)

      expect(detail.body.data.records).toEqual([
        expect.objectContaining({ id: pending.id, role: 'client', status: 'pending' }),
        expect.objectContaining({ id: verified.id, role: 'tailor', status: 'verified', tier: 1 }),
      ])
    } finally {
      await KycProfile.query().where({ id: verified.id }).delete()
      await TailorProfile.query().where({ id: tailor.id }).delete()
    }
  })

  it('rejects a submission with a reason', async () => {
    const member = await makeUser('client')
    const admin = await makeUser('admin')

    await seedPendingKyc(member.profileId!)

    const queue = await apiRequest(app).get('/api/admin/kyc').auth(admin.token)
    const entry = queue.body.data.find((k: { ownerId: string }) => k.ownerId === member.profileId)

    const noReason = await apiRequest(app)
      .post(`/api/admin/kyc/${entry.id}/reject`)
      .auth(admin.token)
      .send({})

    expect(noReason.status).toBe(422)

    const reject = await apiRequest(app)
      .post(`/api/admin/kyc/${entry.id}/reject`)
      .auth(admin.token)
      .send({ reason: 'Selfie does not match ID' })

    expect([200, 201]).toContain(reject.status)
    expect(reject.body.data).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Selfie does not match ID',
    })
  })

  it('gates the review queue on kyc.review', async () => {
    const member = await makeUser('client')

    expect((await apiRequest(app).get('/api/admin/kyc').auth(member.token)).status).toBe(403)
  })
})
