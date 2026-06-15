import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { UserNotification } from 'src/app/models/UserNotification'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { notify } from 'src/app/support/events'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []

async function party (role: 'client' | 'creator') {
    const user = await new User().fill({
        firstName: 'Sync', lastName: role, email: `sync-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    const profile = role === 'creator'
        ? await new CreatorProfile().fill({ userId: user.id, specialisms: [], rating: 0 }).save()
        : await new ClientProfile().fill({ userId: user.id }).save()

    return { user, profileId: profile.id, token: (await auth.create(user)).token }
}

describe('Realtime sync + idempotency HTTP', () => {
    afterEach(async () => {
        for (const id of orderIds) await Job.query().where({ id }).delete()
        for (const id of userIds) {
            await UserNotification.query().where({ userId: id }).delete()
            await CreatorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        orderIds.length = userIds.length = 0
    })

    it('emits notifications idempotently with a dedupe key', async () => {
        const { user } = await party('client')
        const payload = { userId: user.id, type: 'BID_ACCEPTED', title: 'X', description: 'Y', dedupeKey: 'bid-accepted:abc' }

        const first = await notify(payload)
        const second = await notify(payload)
        expect(second.id).toBe(first.id) // same record, not a duplicate

        const count = await UserNotification.query().where({ userId: user.id, dedupeKey: 'bid-accepted:abc' }).count()
        expect(Number(count)).toBe(1)
    })

    it('serves a combined unread badge and forward message polling', async () => {
        const client = await party('client')
        const creator = await party('creator')
        const job = await createOrder({
            title: 'Sync order', price: 40000, clientProfileId: client.profileId, creatorProfileId: creator.profileId,
            clientName: 'Sync client', creatorName: 'Sync creator', promisedDays: 10,
        })
        orderIds.push(job.id)

        // creator sends a message → client has 1 unread message and a notification
        await apiRequest(app).post(`/api/orders/${job.id}/messages`).auth(creator.token).send({ body: 'First message.' })

        const sync = await apiRequest(app).get('/api/sync').auth(client.token)
        expect(sync.status, sync.text).toBe(200)
        expect(sync.body.data.messages.unread).toBe(1)
        expect(sync.body.data.notifications.unread).toBe(1)
        expect(sync.body.data.serverTime).toBeTruthy()

        // client loads the thread and captures the latest cursor
        const initial = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(client.token)
        expect(initial.body.data).toHaveLength(1)
        const cursor = initial.body.latestCursor

        // a new message arrives; polling with ?after returns only the new one
        await apiRequest(app).post(`/api/orders/${job.id}/messages`).auth(creator.token).send({ body: 'Second message.' })
        const polled = await apiRequest(app).get(`/api/orders/${job.id}/messages?after=${encodeURIComponent(cursor)}`).auth(client.token)
        expect(polled.body.data).toHaveLength(1)
        expect(polled.body.data[0].body).toBe('Second message.')
    })
})
