import { afterEach, describe, expect, it } from 'vitest'

import { AdminAuditLog } from 'src/app/models/AdminAuditLog'
import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { hasActiveEntitlement } from 'src/app/support/entitlements'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Ent',
      lastName: role,
      email: `ent-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

describe('Admin entitlement administration HTTP', () => {
  afterEach(async () => {
    for (const id of userIds) {
      await AdminAuditLog.query().where({ adminId: id }).delete()
      await Entitlement.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('grants a plan (idempotently), flips derivation, then revokes it', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    expect(await hasActiveEntitlement(member.model.id, 'itta_plus')).toBe(false)

    const grant = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(admin.token)
      .send({ plan: 'itta_plus' })

    expect([200, 201]).toContain(grant.status)
    expect(grant.body.data).toMatchObject({ plan: 'itta_plus', audience: 'client', active: true })
    expect(await hasActiveEntitlement(member.model.id, 'itta_plus')).toBe(true)

    // granting again doesn't stack a second active entitlement
    await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(admin.token)
      .send({ plan: 'itta_plus' })
    const active = (
      await Entitlement.query().where({ userId: member.model.id, plan: 'itta_plus' }).get()
    )
      .all()
      .filter((e) => Boolean(e.getAttribute('active')))

    expect(active).toHaveLength(1)

    // it shows on the admin user detail
    const detail = await apiRequest(app)
      .get(`/api/admin/users/${member.model.id}`)
      .auth(admin.token)

    expect(detail.body.data.entitlements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ plan: 'itta_plus', planName: 'Premium', active: true }),
      ]),
    )

    // revoke → derivation flips back
    const revoke = await apiRequest(app)
      .delete(`/api/admin/users/${member.model.id}/entitlements/itta_plus`)
      .auth(admin.token)

    expect([200, 201]).toContain(revoke.status)
    expect(revoke.body.data.revoked).toBe(1)
    expect(await hasActiveEntitlement(member.model.id, 'itta_plus')).toBe(false)
  })

  it('validates the plan and gates on entitlements.manage', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')

    const bad = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(admin.token)
      .send({ plan: 'gold_tier' })

    // Any active paid plan from the catalog can be granted (tailor Plus too),
    // but not a role's default Free plan.
    const plus = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(admin.token)
      .send({ plan: 'tailor_plus' })

    expect(plus.status, plus.text).toBe(201)

    const free = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(admin.token)
      .send({ plan: 'client_free' })

    expect(free.status).toBe(422)

    expect(bad.status).toBe(422)

    const forbidden = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/entitlements`)
      .auth(member.token)
      .send({ plan: 'itta_plus' })

    expect(forbidden.status).toBe(403)
  })
})
