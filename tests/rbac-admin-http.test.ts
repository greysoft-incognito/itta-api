import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { Permission } from 'src/app/models/Permission'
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

async function makeUser (role: 'client' | 'admin' = 'client') {
    const model = await new User().fill({
        firstName: 'Rb', lastName: role, email: `rbac-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function assignRole (userId: string, roleKey: string) {
    const role = await Role.query().where({ key: roleKey }).firstOrFail()
    await new UserRole().fill({ userId, roleId: role.id }).save()
}

async function setPermission (userId: string, key: string, effect: 'grant' | 'deny') {
    const permission = await Permission.query().where({ key }).firstOrFail()
    await new UserPermission().fill({ userId, permissionId: permission.id, effect }).save()
}

// GET /admin/support requires `support.manage`; probe it from a local host.
const probe = (token: string, host?: string) => {
    const req = apiRequest(app).get('/api/admin/support').auth(token)

    return host ? req.set('Host', host) : req
}

describe('Admin RBAC + host gate HTTP', () => {
    beforeAll(async () => {
        await syncRbacCatalog()
    })

    afterEach(async () => {
        for (const id of userIds) {
            await UserPermission.query().where({ userId: id }).delete()
            await UserRole.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    afterAll(() => {
        delete process.env.ADMIN_HOST
    })

    it('404s the admin surface from a non-admin host (before any role check)', async () => {
        const admin = await makeUser('admin') // even a superadmin is hidden off-host
        const res = await probe(admin.token, 'shop.itta.com')
        expect(res.status).toBe(404)
    })

    it('honours a configured ADMIN_HOST', async () => {
        process.env.ADMIN_HOST = 'admin.itta.test'
        const admin = await makeUser('admin')
        const ok = await probe(admin.token, 'admin.itta.test')
        expect(ok.status, ok.text).toBe(200)
        const bad = await probe(admin.token, 'random.itta.test')
        expect(bad.status).toBe(404)
        delete process.env.ADMIN_HOST
    })

    it('honours the admin SPA origin when the API uses a separate host', async () => {
        process.env.ADMIN_HOST = 'admin.itta.test'
        const admin = await makeUser('admin')

        const ok = await probe(admin.token, 'api.itta.test')
            .set('Origin', 'https://admin.itta.test')
        expect(ok.status, ok.text).toBe(200)

        const bad = await probe(admin.token, 'api.itta.test')
            .set('Origin', 'https://shop.itta.test')
        expect(bad.status).toBe(404)
        delete process.env.ADMIN_HOST
    })

    it('denies a regular user with no admin roles or permissions', async () => {
        const user = await makeUser('client')
        const res = await probe(user.token)
        expect(res.status).toBe(403)
    })

    it('allows access granted by a role, and via a direct grant', async () => {
        // role bundle (moderator → support.manage)
        const viaRole = await makeUser('client')
        await assignRole(viaRole.model.id, 'moderator')
        expect((await probe(viaRole.token)).status).toBe(200)

        // a one-off direct grant, no role
        const viaGrant = await makeUser('client')
        await setPermission(viaGrant.model.id, 'support.manage', 'grant')
        expect((await probe(viaGrant.token)).status).toBe(200)
    })

    it('lets an individual deny override a role grant', async () => {
        const user = await makeUser('client')
        await assignRole(user.model.id, 'moderator') // grants support.manage
        await setPermission(user.model.id, 'support.manage', 'deny') // …individually revoked
        expect((await probe(user.token)).status).toBe(403)
    })

    it('treats a legacy admin account as superadmin (wildcard)', async () => {
        const admin = await makeUser('admin')
        // support endpoint…
        expect((await probe(admin.token)).status).toBe(200)
        // …and a finance endpoint, via the wildcard
        const refunds = await apiRequest(app).get('/api/admin/refunds').auth(admin.token)
        expect(refunds.status, refunds.text).toBe(200)
    })
})
