import { afterEach, describe, expect, it } from 'vitest'

import { AdminAuditLog } from 'src/app/models/AdminAuditLog'
import { Hash } from '@arkstack/common'
import { PersonalAccessToken } from 'src/app/models/PersonalAccessToken'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'admin', extra: Record<string, unknown> = {}) {
    const model = await new User().fill({
        firstName: role === 'admin' ? 'Mod' : 'Member', lastName: 'U',
        email: `usr-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role, ...extra,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

describe('Admin user management HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await AdminAuditLog.query().where({ adminId: id }).delete()
            await PersonalAccessToken.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('searches the directory and shows an account', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client', { firstName: 'Zubby', lastName: 'Searchme' })

        const list = await apiRequest(app).get('/api/admin/users?q=Searchme').auth(admin.token)
        expect(list.status, list.text).toBe(200)
        expect(list.body.data.some((u: { id: string }) => u.id === member.model.id)).toBe(true)

        const detail = await apiRequest(app).get(`/api/admin/users/${member.model.id}`).auth(admin.token)
        expect(detail.status, detail.text).toBe(200)
        expect(detail.body.data).toMatchObject({ id: member.model.id, suspendedAt: null })
        expect(detail.body.data).toHaveProperty('entitlements')
    })

    it('suspends an account: revokes sessions, blocks login, then reactivates', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client')

        // the member has a live session
        expect((await apiRequest(app).get('/api/auth/me').auth(member.token)).status).toBe(200)

        // suspend → sessions revoked + recorded
        const suspend = await apiRequest(app).post(`/api/admin/users/${member.model.id}/suspend`).auth(admin.token)
            .send({ reason: 'Spam' })
        expect([200, 201]).toContain(suspend.status)
        expect(suspend.body.data.suspendedAt).toBeTruthy()
        expect(Number(await PersonalAccessToken.query().where({ userId: member.model.id }).count())).toBe(0)

        // the old token no longer works…
        expect((await apiRequest(app).get('/api/auth/me').auth(member.token)).status).toBe(401)
        // …and they can't log back in
        const relogin = await apiRequest(app).post('/api/auth/login')
            .send({ email: member.model.email, password: 'password123' })
        expect(relogin.status).toBe(422)

        // reactivate → login works again
        const reactivate = await apiRequest(app).post(`/api/admin/users/${member.model.id}/reactivate`).auth(admin.token)
        expect([200, 201]).toContain(reactivate.status)
        const ok = await apiRequest(app).post('/api/auth/login')
            .send({ email: member.model.email, password: 'password123' })
        expect(ok.status, ok.text).toBe(201)

        // the suspension was audited
        const audited = Number(await AdminAuditLog.query().where({ adminId: admin.model.id, action: 'user.suspend' }).count())
        expect(audited).toBe(1)
    })

    it('force-logs-out a user without suspending', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client')

        const res = await apiRequest(app).post(`/api/admin/users/${member.model.id}/logout`).auth(admin.token)
        expect([200, 201]).toContain(res.status)
        expect((await apiRequest(app).get('/api/auth/me').auth(member.token)).status).toBe(401)
        // not suspended → can log back in
        const relogin = await apiRequest(app).post('/api/auth/login').send({ email: member.model.email, password: 'password123' })
        expect(relogin.status, relogin.text).toBe(201)
    })

    it('blocks self-suspension and gates on users.manage', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client')

        // an admin cannot suspend themselves
        expect((await apiRequest(app).post(`/api/admin/users/${admin.model.id}/suspend`).auth(admin.token).send({})).status).toBe(422)
        // a regular user can't reach user management
        expect((await apiRequest(app).get('/api/admin/users').auth(member.token)).status).toBe(403)
    })
})
