import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const profileIds: string[] = []

async function makeUser(role: 'tailor' | 'admin') {
  const user = await new User()
    .fill({
      firstName: 'Ky',
      lastName: role,
      email: `kyc-tier-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(user.id)

  if (role === 'tailor') {
    const profile = await new TailorProfile().fill({ userId: user.id }).save()

    profileIds.push(profile.id)
  }

  return { user, token: (await auth.create(user)).token }
}

describe('Admin KYC tier HTTP', () => {
  afterEach(async () => {
    for (const pid of profileIds)
      await KycProfile.query().where({ ownerType: 'TailorProfile', ownerId: pid }).delete()
    for (const id of userIds) {
      await TailorProfile.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    profileIds.length = userIds.length = 0
  })

  it('sets and clears the tier of a user profile', async () => {
    const member = await makeUser('tailor')
    const admin = await makeUser('admin')

    const set = await apiRequest(app)
      .put(`/api/admin/users/${member.user.id}/kyc`)
      .auth(admin.token)
      .send({ role: 'tailor', tier: 2 })

    expect(set.status, set.text).toBe(200)
    expect(set.body.data.tier).toBe(2)
    expect(set.body.data.status).toBe('verified')

    const me = await apiRequest(app).get('/api/me/kyc').auth(member.token)

    expect(me.body.data.tier).toBe(2)

    const detail = await apiRequest(app).get(`/api/admin/users/${member.user.id}`).auth(admin.token)
    const account = detail.body.data.accounts.find((a: { type: string }) => a.type === 'tailor')

    expect(account.kycTier).toBe(2)

    const cleared = await apiRequest(app)
      .put(`/api/admin/users/${member.user.id}/kyc`)
      .auth(admin.token)
      .send({ role: 'tailor', tier: 0 })

    expect(cleared.status, cleared.text).toBe(200)
    expect(cleared.body.data.status).toBe('unverified')

    const after = await apiRequest(app).get('/api/me/kyc').auth(member.token)

    expect(after.body.data.tier).toBe(0)
  })

  it('refuses a role the user has no profile for', async () => {
    const member = await makeUser('tailor')
    const admin = await makeUser('admin')

    const res = await apiRequest(app)
      .put(`/api/admin/users/${member.user.id}/kyc`)
      .auth(admin.token)
      .send({ role: 'seller', tier: 1 })

    expect(res.status, res.text).toBe(422)
  })

  it('is closed to non-admins', async () => {
    const member = await makeUser('tailor')

    const res = await apiRequest(app)
      .put(`/api/admin/users/${member.user.id}/kyc`)
      .auth(member.token)
      .send({ role: 'tailor', tier: 2 })

    expect(res.status).toBe(403)
  })
})
