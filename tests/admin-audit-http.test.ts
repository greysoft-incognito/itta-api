import { afterEach, describe, expect, it } from 'vitest'

import { AdminAuditLog } from 'src/app/models/AdminAuditLog'
import { Hash } from '@arkstack/common'
import { SupportTicket } from 'src/app/models/SupportTicket'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'admin') {
    const model = await new User().fill({
        firstName: 'Aud', lastName: role, email: `aud-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

describe('Admin audit log HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await AdminAuditLog.query().where({ adminId: id }).delete()
            await SupportTicket.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('logs a mutating admin action with actor + permission + target, and reads it back', async () => {
        const member = await makeUser('client')
        const admin = await makeUser('admin')

        // a user files a ticket; the admin resolves it (a mutating admin action)
        const filed = await apiRequest(app).post('/api/me/support').auth(member.token)
            .send({ kind: 'problem', subject: 'Stuck', message: 'Help please.' })
        const ticketId = filed.body.data.id
        const update = await apiRequest(app).patch(`/api/admin/support/${ticketId}`).auth(admin.token)
            .send({ status: 'resolved', response: 'Sorted.' })
        expect(update.status, update.text).toBe(200)

        // the audit trail captured it
        const audit = await apiRequest(app).get('/api/admin/audit?action=support.update').auth(admin.token)
        expect(audit.status, audit.text).toBe(200)
        const entry = audit.body.data.find((e: { targetId: string }) => e.targetId === ticketId)
        expect(entry).toBeDefined()
        expect(entry).toMatchObject({
            adminId: admin.model.id,
            permission: 'support.manage',
            action: 'support.update',
            targetType: 'SupportTicket',
        })
        expect(entry.meta.status).toBe('resolved')
    })

    it('logs an admin coin adjustment', async () => {
        const member = await makeUser('client')
        const admin = await makeUser('admin')

        await apiRequest(app).post(`/api/admin/gamification/${member.model.id}/coins`).auth(admin.token)
            .send({ delta: 25, reason: 'Goodwill' })

        const audit = await apiRequest(app).get(`/api/admin/audit?action=gamification.adjust`).auth(admin.token)
        const entry = audit.body.data.find((e: { targetId: string }) => e.targetId === member.model.id)
        expect(entry).toBeDefined()
        expect(entry.permission).toBe('gamification.adjust')
        expect(entry.meta.applied).toBe(25)
    })

    it('gates the audit trail behind audit.view', async () => {
        const user = await makeUser('client') // no admin roles/permissions
        const res = await apiRequest(app).get('/api/admin/audit').auth(user.token)
        expect(res.status).toBe(403)
    })
})
