import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { UserPreference } from 'src/app/models/UserPreference'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user () {
    const model = await new User().fill({
        firstName: 'Pref', lastName: 'User', email: `pref-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return model
}

describe('User preferences HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await UserPreference.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('returns defaults, applies a partial upsert, and persists', async () => {
        const token = (await auth.create(await user())).token

        const defaults = await apiRequest(app).get('/api/me/preferences').auth(token)
        expect(defaults.status).toBe(200)
        expect(defaults.body.data).toMatchObject({
            region: { country: 'Nigeria', currency: 'NGN', language: 'English' },
            privacy: { visibility: 'public', showMeasurements: false, allowMessages: true },
        })

        const updated = await apiRequest(app).put('/api/me/preferences').auth(token)
            .send({ language: 'Yorùbá', visibility: 'followers', showMeasurements: true })
        expect(updated.status).toBe(202)
        expect(updated.body.data.region.language).toBe('Yorùbá')
        expect(updated.body.data.region.currency).toBe('NGN') // untouched
        expect(updated.body.data.privacy).toMatchObject({ visibility: 'followers', showMeasurements: true, allowMessages: true })

        // Persisted across requests.
        const reread = await apiRequest(app).get('/api/me/preferences').auth(token)
        expect(reread.body.data.region.language).toBe('Yorùbá')
        expect(reread.body.data.privacy.visibility).toBe('followers')
    })

    it('ignores an invalid visibility value', async () => {
        const token = (await auth.create(await user())).token

        const res = await apiRequest(app).put('/api/me/preferences').auth(token)
            .send({ visibility: 'everyone' })
        expect(res.status).toBe(202)
        expect(res.body.data.privacy.visibility).toBe('public') // unchanged default
    })
})
