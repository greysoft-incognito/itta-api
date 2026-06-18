import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

describe('public client profile resolves by user id', () => {
    afterEach(async () => {
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = 0
    })

    it('GET /clients/:userId returns the profile keyed by the user id', async () => {
        const viewer = await new User().fill({
            firstName: 'View', lastName: 'Er', email: `cv-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        userIds.push(viewer.id)
        await new ClientProfile().fill({ userId: viewer.id }).save()
        const token = (await auth.create(viewer)).token

        const subject = await new User().fill({
            firstName: 'Sub', lastName: 'Ject', email: `cs-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        userIds.push(subject.id)
        await new ClientProfile().fill({ userId: subject.id }).save()

        // Content carries the client's USER id; the route must resolve by it.
        const res = await apiRequest(app).get(`/api/clients/${subject.id}`).auth(token)
        expect(res.status, res.text).toBe(200)
        expect(res.body.data.id, 'resource id is the user id').toBe(subject.id)
        expect(res.body.data.name).toBe('Sub Ject')

        // The follow endpoint resolves by user id too.
        const follow = await apiRequest(app).post(`/api/clients/${subject.id}/follow`).auth(token)
        expect(follow.status, follow.text).toBeLessThan(400)
    })
})
