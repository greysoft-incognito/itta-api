import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AdminAuditLog } from 'src/app/models/AdminAuditLog'
import { Hash } from '@arkstack/common'
import { Role } from 'src/app/models/Role'
import { User } from 'src/app/models/User'
import { UserPermission } from 'src/app/models/UserPermission'
import { UserRole } from 'src/app/models/UserRole'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { syncRbacCatalog } from 'src/app/support/permissions'

const userIds: string[] = []
const roleKeys: string[] = []

async function makeUser(role: 'client' | 'admin') {
  const model = await new User()
    .fill({
      firstName: 'Acc',
      lastName: role,
      email: `acc-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()

  userIds.push(model.id)

  return { model, token: (await auth.create(model)).token }
}

describe('Admin access (RBAC) management HTTP', () => {
  beforeAll(async () => {
    await syncRbacCatalog()
  })

  afterEach(async () => {
    for (const key of roleKeys) await Role.query().where({ key }).delete()
    roleKeys.length = 0
    for (const id of userIds) {
      await AdminAuditLog.query().where({ adminId: id }).delete()
      await UserPermission.query().where({ userId: id }).delete()
      await UserRole.query().where({ userId: id }).delete()
      await User.query().where({ id }).delete()
    }
    userIds.length = 0
  })

  it('CRUDs roles and lists the permission catalog', async () => {
    const admin = await makeUser('admin')

    const perms = await apiRequest(app).get('/api/admin/permissions').auth(admin.token)

    expect(perms.status, perms.text).toBe(200)
    expect(perms.body.data.some((p: { key: string }) => p.key === 'support.manage')).toBe(true)

    const key = `curator-${randomUUID().slice(0, 6)}`

    roleKeys.push(key)
    const created = await apiRequest(app)
      .post('/api/admin/roles')
      .auth(admin.token)
      .send({
        key,
        description: 'Content curator',
        permissions: ['support.manage', 'reports.moderate'],
      })

    expect(created.status, created.text).toBe(201)
    expect(created.body.data.permissions.sort()).toEqual(['reports.moderate', 'support.manage'])

    // duplicate key is rejected
    const dup = await apiRequest(app).post('/api/admin/roles').auth(admin.token).send({ key })

    expect(dup.status).toBe(422)

    // narrow the permission set
    const updated = await apiRequest(app)
      .patch(`/api/admin/roles/${key}`)
      .auth(admin.token)
      .send({ permissions: ['support.manage'] })

    expect(updated.status, updated.text).toBe(200)
    expect(updated.body.data.permissions).toEqual(['support.manage'])
  })

  it('grants access via role, lets a deny override it, and revokes — verified through the real gate', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')
    const key = `curator-${randomUUID().slice(0, 6)}`

    roleKeys.push(key)
    await apiRequest(app)
      .post('/api/admin/roles')
      .auth(admin.token)
      .send({ key, permissions: ['support.manage'] })

    // before any grant the member can't reach a support-gated endpoint
    expect((await apiRequest(app).get('/api/admin/support').auth(member.token)).status).toBe(403)

    // assign the role → access granted (proven by hitting the real /admin/support gate)
    const assigned = await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/roles`)
      .auth(admin.token)
      .send({ role: key })

    expect([200, 201]).toContain(assigned.status)
    expect((await apiRequest(app).get('/api/admin/support').auth(member.token)).status).toBe(200)

    // the access view reflects role + effective grant
    const view = await apiRequest(app)
      .get(`/api/admin/users/${member.model.id}/access`)
      .auth(admin.token)

    expect(view.body.data.roles).toContain(key)
    expect(view.body.data.grants).toContain('support.manage')

    // an individual deny overrides the role
    await apiRequest(app)
      .put(`/api/admin/users/${member.model.id}/permissions`)
      .auth(admin.token)
      .send({ key: 'support.manage', effect: 'deny' })
    expect((await apiRequest(app).get('/api/admin/support').auth(member.token)).status).toBe(403)

    // clearing the override restores role-granted access
    await apiRequest(app)
      .delete(`/api/admin/users/${member.model.id}/permissions/support.manage`)
      .auth(admin.token)
    expect((await apiRequest(app).get('/api/admin/support').auth(member.token)).status).toBe(200)

    // revoking the role removes access
    await apiRequest(app)
      .delete(`/api/admin/users/${member.model.id}/roles/${key}`)
      .auth(admin.token)
    expect((await apiRequest(app).get('/api/admin/support').auth(member.token)).status).toBe(403)
  })

  it('requires admin.manage to manage access', async () => {
    const member = await makeUser('client')

    expect((await apiRequest(app).get('/api/admin/roles').auth(member.token)).status).toBe(403)
    expect(
      (await apiRequest(app).post('/api/admin/roles').auth(member.token).send({ key: 'x' })).status,
    ).toBe(403)
  })

  it('reports the caller effective permissions via /admin/me', async () => {
    // a superadmin (legacy bridge) reports the wildcard
    const admin = await makeUser('admin')
    const adminMe = await apiRequest(app).get('/api/admin/me').auth(admin.token)

    expect(adminMe.status, adminMe.text).toBe(200)
    expect(adminMe.body.data).toMatchObject({ isAdmin: true })
    expect(adminMe.body.data.permissions).toContain('*')

    // a member with one role reports just that role's permissions
    const member = await makeUser('client')
    const key = `curator-${randomUUID().slice(0, 6)}`

    roleKeys.push(key)
    await apiRequest(app)
      .post('/api/admin/roles')
      .auth(admin.token)
      .send({ key, permissions: ['support.manage'] })
    await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/roles`)
      .auth(admin.token)
      .send({ role: key })
    const memberMe = await apiRequest(app).get('/api/admin/me').auth(member.token)

    expect(memberMe.body.data).toMatchObject({ isAdmin: true, permissions: ['support.manage'] })

    // a plain user has no admin access
    const plain = await makeUser('client')
    const plainMe = await apiRequest(app).get('/api/admin/me').auth(plain.token)

    expect(plainMe.body.data).toMatchObject({ isAdmin: false, permissions: [] })
  })

  it('lists users who hold a role or override, filtered by role, and counts role holders', async () => {
    const admin = await makeUser('admin')
    const member = await makeUser('client')
    const overridden = await makeUser('client')
    const plain = await makeUser('client')
    const key = `curator-${randomUUID().slice(0, 6)}`

    roleKeys.push(key)
    await apiRequest(app)
      .post('/api/admin/roles')
      .auth(admin.token)
      .send({ key, permissions: ['support.manage'] })
    await apiRequest(app)
      .post(`/api/admin/users/${member.model.id}/roles`)
      .auth(admin.token)
      .send({ role: key })
    await apiRequest(app)
      .put(`/api/admin/users/${overridden.model.id}/permissions`)
      .auth(admin.token)
      .send({ key: 'kyc.review', effect: 'grant' })

    const res = await apiRequest(app)
      .get('/api/admin/access/users?per_page=100')
      .auth(admin.token)

    expect(res.status, res.text).toBe(200)
    expect(res.body.meta).toBeTruthy()

    const ids = res.body.data.map((u: { id: string }) => u.id)

    expect(ids).toContain(member.model.id)
    expect(ids).toContain(overridden.model.id)
    expect(ids).toContain(admin.model.id)
    expect(ids).not.toContain(plain.model.id)

    const row = res.body.data.find((u: { id: string }) => u.id === overridden.model.id)

    expect(row.overrides).toEqual([{ key: 'kyc.review', effect: 'grant' }])

    const byRole = await apiRequest(app)
      .get(`/api/admin/access/users?role=${key}`)
      .auth(admin.token)

    expect(byRole.body.data.map((u: { id: string }) => u.id)).toEqual([member.model.id])
    expect(byRole.body.data[0].roles).toEqual([key])

    const roles = await apiRequest(app).get('/api/admin/roles').auth(admin.token)
    const role = roles.body.data.find((r: { key: string }) => r.key === key)

    expect(role.userCount).toBe(1)
  })
})
