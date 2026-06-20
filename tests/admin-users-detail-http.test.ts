import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { SupportTicket } from 'src/app/models/SupportTicket'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'admin') {
    const user = await new User().fill({
        firstName: role === 'admin' ? 'Ops' : 'Tunde', lastName: 'Detail',
        email: `det-${randomUUID()}@example.com`, password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    return { user, token: (await auth.create(user)).token }
}

describe('Admin user detail', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await SupportTicket.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('returns the user with accounts + associated content, and an avatar field on the list', async () => {
        const target = await makeUser('client')
        const admin = await makeUser('admin')
        await new ClientProfile().fill({ userId: target.user.id }).save()
        await new SupportTicket().fill({
            userId: target.user.id, kind: 'question', subject: 'Help', message: 'Hi', status: 'open',
        }).save()

        const detail = await apiRequest(app).get(`/api/admin/users/${target.user.id}`).auth(admin.token)
        expect(detail.status, detail.text).toBe(200)
        expect(detail.body.data.accounts.some((a: { type: string }) => a.type === 'client')).toBe(true)
        expect(detail.body.data.supportTickets).toHaveLength(1)
        expect(detail.body.data).toHaveProperty('disputes')

        const list = await apiRequest(app).get('/api/admin/users?perPage=50').auth(admin.token)
        expect(list.status, list.text).toBe(200)
        expect(list.body.data[0]).toHaveProperty('avatarUrl')

        // The paginated per-user listings endpoint (drives the infinite-scroll panel).
        const listings = await apiRequest(app).get(`/api/admin/users/${target.user.id}/listings`).auth(admin.token)
        expect(listings.status, listings.text).toBe(200)
        expect(Array.isArray(listings.body.data)).toBe(true)
    })
})
