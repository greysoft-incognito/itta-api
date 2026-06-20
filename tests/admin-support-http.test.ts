import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { SupportTicket } from 'src/app/models/SupportTicket'
import { SupportTicketMessage } from 'src/app/models/SupportTicketMessage'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const ticketIds: string[] = []

async function makeUser (role: 'client' | 'admin') {
    const user = await new User().fill({
        firstName: role === 'admin' ? 'Sup' : 'Ada', lastName: 'Port',
        email: `sup-${randomUUID()}@example.com`, password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    return { user, token: (await auth.create(user)).token }
}

describe('Admin support ticket thread', () => {
    afterEach(async () => {
        for (const id of ticketIds) {
            await SupportTicketMessage.query().where({ supportTicketId: id }).delete()
            await SupportTicket.query().where({ id }).delete()
        }
        for (const id of userIds) await User.query().where({ id }).delete()
        ticketIds.length = userIds.length = 0
    })

    it('inspects a ticket, posts a follow-up, and bumps open → in-progress', async () => {
        const owner = await makeUser('client')
        const admin = await makeUser('admin')
        const ticket = await new SupportTicket().fill({
            userId: owner.user.id, kind: 'problem', subject: 'Login fails',
            message: 'I cannot log in.', status: 'open',
        }).save()
        ticketIds.push(ticket.id)

        // detail includes the submitting user + empty thread
        const detail = await apiRequest(app).get(`/api/admin/support/${ticket.id}`).auth(admin.token)
        expect(detail.status, detail.text).toBe(200)
        expect(detail.body.data.user.email).toBe(owner.user.email)
        expect(detail.body.data.messages).toHaveLength(0)

        // post a follow-up
        const sent = await apiRequest(app).post(`/api/admin/support/${ticket.id}/messages`)
            .auth(admin.token).send({ body: 'Can you share a screenshot?' })
        expect([200, 201], sent.text).toContain(sent.status)
        expect(sent.body.data.messages).toHaveLength(1)
        expect(sent.body.data.messages[0].authorType).toBe('admin')
        expect(sent.body.data.status).toBe('in-progress')

        // a non-admin can't reach the thread
        expect((await apiRequest(app).get(`/api/admin/support/${ticket.id}`).auth(owner.token)).status).toBe(403)
    })
})
