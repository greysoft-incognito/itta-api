import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function clientUser () {
    const model = await new User().fill({
        firstName: 'Multi', lastName: 'Profile', email: `mp-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)
    await model.clientProfile().with('user').make().save()

    return { token: (await auth.create(model)).token, model }
}

describe('User profiles (multi-account) HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await ClientProfile.query().where({ userId: id }).delete()
            await CreatorProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('lists profiles, links the other role, and switches active', async () => {
        const { token } = await clientUser()

        const before = await apiRequest(app).get('/api/me/profiles').auth(token)
        expect(before.status).toBe(200)
        expect(before.body.data.activeRole).toBe('client')
        expect(before.body.data.profiles).toHaveLength(1)

        // Link a creator profile.
        const created = await apiRequest(app).post('/api/me/profiles').auth(token)
            .send({ role: 'creator', location: 'Lagos', specialisms: ['agbada'], startingPrice: 25000 })
        expect([200, 201]).toContain(created.status)
        expect(created.body.data).toMatchObject({ role: 'creator', specialisms: ['agbada'] })

        const both = await apiRequest(app).get('/api/me/profiles').auth(token)
        expect(both.body.data.profiles.map((p: { role: string }) => p.role).sort()).toEqual(['client', 'creator'])

        // Switch active role; a fresh request sees it (role is read per request).
        const switched = await apiRequest(app).post('/api/me/profiles/switch').auth(token).send({ role: 'creator' })
        expect(switched.body.data.activeRole).toBe('creator')
        const after = await apiRequest(app).get('/api/me/profiles').auth(token)
        expect(after.body.data.activeRole).toBe('creator')
    })

    it('rejects duplicate profiles and switching to one you do not have', async () => {
        const { token } = await clientUser()

        // Already a client → 409.
        const dup = await apiRequest(app).post('/api/me/profiles').auth(token).send({ role: 'client' })
        expect(dup.status).toBe(409)

        // No creator profile yet → switch 422.
        const badSwitch = await apiRequest(app).post('/api/me/profiles/switch').auth(token).send({ role: 'creator' })
        expect(badSwitch.status).toBe(422)
    })
})
