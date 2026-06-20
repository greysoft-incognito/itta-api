import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'admin') {
    const model = await new User().fill({
        firstName: 'Met', lastName: role, email: `met-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

describe('Admin metrics overview HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = 0
    })

    it('returns a structured overview for metrics.view, gated otherwise', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client')

        const res = await apiRequest(app).get('/api/admin/metrics').auth(admin.token)
        expect(res.status, res.text).toBe(200)
        const d = res.body.data
        expect(d.users.total).toBeGreaterThanOrEqual(2)
        expect(d).toHaveProperty('revenue.gmv')
        expect(d).toHaveProperty('queues.openReports')
        expect(d).toHaveProperty('marketplaceOrders')
        expect(Array.isArray(d.recentActivity)).toBe(true)

        // gated
        expect((await apiRequest(app).get('/api/admin/metrics').auth(member.token)).status).toBe(403)
    })
})
