import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const userIds: string[] = []

describe('image upload route + profile update', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    async function client () {
        const user = await new User().fill({
            firstName: 'Lola', lastName: 'Client', email: `up-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        userIds.push(user.id)
        await new ClientProfile().fill({ userId: user.id }).save()

        return { user, token: (await auth.create(user)).token }
    }

    it('POST /me/uploads is wired and requires a file', async () => {
        const { token } = await client()

        const res = await apiRequest(app).post('/api/me/uploads').auth(token).send({})
        expect(res.status, res.text).toBe(422)
    })

    it('PUT /me/profile persists name + location', async () => {
        const { token } = await client()

        const update = await apiRequest(app).put('/api/me/profile').auth(token).send({
            name: 'Lola Ade', location: 'Lekki, Lagos',
        })
        expect(update.status, update.text).toBe(202)

        const show = await apiRequest(app).get('/api/me/profile').auth(token)
        expect(show.body.data.name).toBe('Lola Ade')
        expect(show.body.data.location).toBe('Lekki, Lagos')
    })
})
