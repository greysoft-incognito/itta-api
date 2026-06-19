import { afterEach, describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { Media } from 'src/app/models/Media'
import { SewRequest } from 'src/app/models/SewRequest'
import { Storage } from '@arkstack/filesystem'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []
const postIds: string[] = []

async function party (role: 'client' | 'creator', first: string) {
    const user = await new User().fill({
        firstName: first, lastName: 'Msg', email: `msg-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    const profile = role === 'creator'
        ? await new CreatorProfile().fill({ userId: user.id, specialisms: [], rating: 0 }).save()
        : await new ClientProfile().fill({ userId: user.id }).save()

    return { user, profileId: profile.id, token: (await auth.create(user)).token }
}

/** A persisted (pending) Media row owned by `ownerId`, with its backing object. */
async function makeMedia (ownerId: string): Promise<Media> {
    const objectKey = `uploads/${ownerId}/${randomUUID()}.png`
    await Storage.disk('public').put(objectKey, Buffer.from('x'))

    return new Media().fill({
        ownerId, disk: 'public', objectKey, url: `http://localhost:3000/${objectKey}`,
        mimeType: 'image/png', byteSize: 1, checksum: randomUUID(),
        purpose: 'attachment', status: 'pending', variants: {},
    }).save()
}

describe('Messaging HTTP', () => {
    afterEach(async () => {
        for (const id of orderIds) await Job.query().where({ id }).delete()
        for (const id of postIds) await SewRequest.query().where({ id }).delete()
        for (const id of userIds) {
            await UserNotification.query().where({ userId: id }).delete()
            // Media delete cascades its attachments (ON DELETE CASCADE).
            for (const media of (await Media.query().where({ ownerId: id }).get()).all()) await media.delete()
            await CreatorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        orderIds.length = userIds.length = postIds.length = 0
    })

    it('runs an order thread with read tracking and unread counts', async () => {
        const client = await party('client', 'Ada')
        const creator = await party('creator', 'Bode')
        const job = await createOrder({
            title: 'Chat order', price: 40000, clientProfileId: client.profileId, creatorProfileId: creator.profileId,
            clientName: 'Ada Msg', creatorName: 'Bode Msg', promisedDays: 10,
        })
        orderIds.push(job.id)

        // empty thread
        const empty = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(creator.token)
        expect(empty.status, empty.text).toBe(200)
        expect(empty.body.data).toHaveLength(0)
        expect(empty.body.conversation.unreadCount).toBe(0)

        // creator sends a message
        const sent = await apiRequest(app).post(`/api/orders/${job.id}/messages`).auth(creator.token)
            .send({ body: 'Starting on your agbada today.' })
        expect(sent.status, sent.text).toBe(201)
        expect(sent.body.data.fromRole).toBe('creator')

        // client sees it as unread
        const clientView = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(client.token)
        expect(clientView.body.data).toHaveLength(1)
        expect(clientView.body.conversation.unreadCount).toBe(1)
        const badge = await apiRequest(app).get('/api/messages/unread-count').auth(client.token)
        expect(badge.body.data.unread).toBe(1)
        console.log(clientView)
        // client reads, then replies
        const read = await apiRequest(app).post(`/api/orders/${job.id}/messages/read`).auth(client.token)
        expect([200, 201]).toContain(read.status)
        expect((await apiRequest(app).get('/api/messages/unread-count').auth(client.token)).body.data.unread).toBe(0)
        await apiRequest(app).post(`/api/orders/${job.id}/messages`).auth(client.token).send({ body: 'Wonderful, thank you!' })

        // now the creator has one unread, and the thread has both messages in order
        const creatorView = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(creator.token)
        expect(creatorView.body.data).toHaveLength(2)
        expect(creatorView.body.data[0].fromRole).toBe('creator')
        expect(creatorView.body.data[1].fromRole).toBe('client')
        expect(creatorView.body.conversation.unreadCount).toBe(1)

        // conversations list surfaces the thread with its last message
        const threads = await apiRequest(app).get('/api/conversations').auth(creator.token)
        expect(threads.body.data).toHaveLength(1)
        expect(threads.body.data[0].lastMessage.body).toBe('Wonderful, thank you!')
        expect(threads.body.data[0].unreadCount).toBe(1)

        // a stranger cannot read the thread
        const stranger = await party('creator', 'Zed')
        const forbidden = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(stranger.token)
        expect(forbidden.status).toBe(403)
    })

    it('attaches message photos through the owned-media service', async () => {
        const client = await party('client', 'Ada')
        const creator = await party('creator', 'Bode')
        const job = await createOrder({
            title: 'Photo order', price: 50000, clientProfileId: client.profileId, creatorProfileId: creator.profileId,
            clientName: 'Ada Msg', creatorName: 'Bode Msg', promisedDays: 10,
        })
        orderIds.push(job.id)

        // The creator uploads media (own), then sends it as a message attachment.
        const mine = await makeMedia(creator.user.id)
        // A photo owned by the *client* — the creator may not attach it.
        const foreign = await makeMedia(client.user.id)

        const sent = await apiRequest(app).post(`/api/orders/${job.id}/messages`).auth(creator.token)
            .send({ body: 'Here is the fabric.', photos: [mine.id, foreign.id] })
        expect(sent.status, sent.text).toBe(201)
        // Only the creator's own media is attached and resolved; the foreign id is dropped.
        expect(sent.body.data.photoUrls).toHaveLength(1)
        expect(sent.body.data.photoUrls[0]).toContain(mine.objectKey)

        // The attached media flips to 'attached'; the foreign one stays untouched.
        expect((await Media.query().where({ id: mine.id }).first())?.getAttribute('status')).toBe('attached')
        expect((await Media.query().where({ id: foreign.id }).first())?.getAttribute('status')).toBe('pending')

        // Re-reading the thread hydrates the same photo URLs.
        const view = await apiRequest(app).get(`/api/orders/${job.id}/messages`).auth(client.token)
        expect(view.status, view.text).toBe(200)
        expect(view.body.data).toHaveLength(1)
        expect(view.body.data[0].photoUrls).toHaveLength(1)
        expect(view.body.data[0].photoUrls[0]).toContain(mine.objectKey)
    })

    it('supports a pre-acceptance bid thread', async () => {
        const client = await party('client', 'Ada')
        const creator = await party('creator', 'Bode')

        const post = await new SewRequest().fill({
            userId: client.user.id, body: 'Need an agbada set.', tags: [], budgetKind: 'open', status: 'open',
        }).save()
        postIds.push(post.id)
        const bid = await new Bid().fill({
            postId: post.id, creatorId: creator.profileId, creatorName: 'Bode Msg', creatorRating: 0,
            creatorProSubscriber: false, amount: 30000, estimatedDays: 10, status: 'pending', viewedByClient: false,
        }).save()

        const sent = await apiRequest(app).post(`/api/bids/${bid.id}/messages`).auth(creator.token)
            .send({ body: 'Happy to discuss the embroidery options.' })
        expect(sent.status, sent.text).toBe(201)

        const clientView = await apiRequest(app).get(`/api/bids/${bid.id}/messages`).auth(client.token)
        expect(clientView.status).toBe(200)
        expect(clientView.body.data).toHaveLength(1)
        expect(clientView.body.conversation.contextType).toBe('bid')
    })
})
