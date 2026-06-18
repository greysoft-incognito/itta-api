import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

describe('settings preference endpoints', () => {
    afterEach(async () => {
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = 0
    })

    async function token () {
        const user = await new User().fill({
            firstName: 'Pref', lastName: 'User', email: `pf-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        userIds.push(user.id)
        await new ClientProfile().fill({ userId: user.id }).save()

        return (await auth.create(user)).token
    }

    it('region/privacy preferences round-trip', async () => {
        const t = await token()

        const show = await apiRequest(app).get('/api/me/preferences').auth(t)
        expect(show.status, show.text).toBe(200)
        expect(show.body.data.region).toBeDefined()
        expect(show.body.data.privacy).toBeDefined()

        const update = await apiRequest(app).put('/api/me/preferences').auth(t).send({
            country: 'Ghana', visibility: 'followers', allowMessages: false,
        })
        expect(update.status, update.text).toBe(202)
        expect(update.body.data.region.country).toBe('Ghana')
        expect(update.body.data.privacy.visibility).toBe('followers')
        expect(update.body.data.privacy.allowMessages).toBe(false)
    })

    it('notification preferences round-trip', async () => {
        const t = await token()

        const show = await apiRequest(app).get('/api/notifications/preferences').auth(t)
        expect(show.status, show.text).toBe(200)

        const next = { ...show.body.data, order: { in_app: true, push: false, email: false } }
        const update = await apiRequest(app).put('/api/notifications/preferences').auth(t)
            .send({ preferences: next })
        expect(update.status, update.text).toBeLessThan(300)
        expect(update.body.data.order.push).toBe(false)
    })
})
