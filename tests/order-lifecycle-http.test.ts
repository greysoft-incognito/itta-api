import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const postIds: string[] = []
const userIds: string[] = []
let clientToken = ''
let creatorToken = ''
let clientUserId = ''
let creatorUserId = ''

async function makeUser (role: 'client' | 'creator'): Promise<User> {
    const user = await new User().fill({
        firstName: role === 'creator' ? 'Zainab' : 'Amina',
        lastName: `${role} ${randomUUID().slice(0, 8)}`,
        email: `ol-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    return user
}

async function creatorToken_ (): Promise<string> {
    const creator = await makeUser('creator')
    await new CreatorProfile().fill({ userId: creator.id, specialisms: [], rating: 0, reviewCount: 0 }).save()

    return (await auth.create(creator)).token
}

describe('Order lifecycle HTTP', () => {
    beforeAll(async () => {
        const client = await makeUser('client')
        await new ClientProfile().fill({ userId: client.id }).save()
        clientToken = (await auth.create(client)).token
        clientUserId = client.id

        const creator = await makeUser('creator')
        await new CreatorProfile().fill({ userId: creator.id, specialisms: [], rating: 0, reviewCount: 0 }).save()
        creatorToken = (await auth.create(creator)).token
        creatorUserId = creator.id
    })

    afterEach(async () => {
        // Deleting the post cascades bid → order → milestones.
        for (const id of postIds) await SewRequest.query().where({ id }).delete()
        postIds.length = 0
        // The client/creator users are shared across cases, so clear their
        // notifications between runs to keep per-test counts deterministic.
        for (const id of [clientUserId, creatorUserId]) {
            await UserNotification.query().where({ userId: id }).delete()
        }
    })

    afterAll(async () => {
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = 0
    })

    async function acceptedOrder () {
        const post = await apiRequest(app).post('/api/sew-posts').auth(clientToken).send({
            body: 'Ankara co-ord set for a weekend event.', tags: ['Ankara'], budget: { kind: 'fixed', amount: 40000 },
        })
        postIds.push(post.body.data.id)
        const bid = await apiRequest(app).post(`/api/sew-posts/${post.body.data.id}/bids`).auth(creatorToken).send({
            amount: 38000, estimatedDays: 12, message: 'On it.',
        })
        const accepted = await apiRequest(app).post(`/api/bids/${bid.body.data.id}/accept`).auth(clientToken).send({})

        return accepted.body.data.order
    }

    it('creates an order with milestones and runs the delivery lifecycle', async () => {
        const order = await acceptedOrder()
        expect(order.fashionId).toMatch(/^ITT-P-/)
        expect(order.currentStage).toBe('request-accepted')
        expect(order.milestones).toHaveLength(6)
        expect(order.milestones[0].reachedAt).toBeTruthy()
        expect(order.milestones[1].reachedAt).toBeNull()
        expect(order.promisedDate).toBeTruthy()
        expect(order.originalPromisedDate).toBe(order.promisedDate)
        expect(order.deadlineState).toBeTruthy()
        const orderId = order.id

        // it appears in the creator's order list
        const list = await apiRequest(app).get('/api/orders').auth(creatorToken)
        expect(list.body.data.some((o: { id: string }) => o.id === orderId)).toBe(true)

        // out-of-order advance is rejected
        const skip = await apiRequest(app).patch(`/api/orders/${orderId}/milestones`).auth(creatorToken).send({ stage: 'delivered' })
        expect(skip.status).toBe(422)

        // creator advances in order through delivery
        for (const stage of ['fabric-received', 'cutting-started', 'sewing-in-progress', 'delivered']) {
            const res = await apiRequest(app).patch(`/api/orders/${orderId}/milestones`).auth(creatorToken).send({ stage, note: `${stage} done` })
            expect(res.status, res.text).toBe(200)
            expect(res.body.data.currentStage).toBe(stage)
        }
        const delivered = await apiRequest(app).get(`/api/orders/${orderId}`).auth(creatorToken)
        expect(delivered.body.data.deliveredDate).toBeTruthy()
        expect(delivered.body.data.status).toBe('active') // not complete until client confirms

        // each milestone advance notifies the client
        const milestoneNotes = (await UserNotification.query().where({ userId: clientUserId, type: 'MILESTONE_UPDATED' }).get()).all()
        expect(milestoneNotes.length).toBeGreaterThanOrEqual(1)

        // a creator cannot confirm receipt; the client can
        const creatorConfirm = await apiRequest(app).patch(`/api/orders/${orderId}/received`).auth(creatorToken)
        expect(creatorConfirm.status).toBe(403)

        const received = await apiRequest(app).patch(`/api/orders/${orderId}/received`).auth(clientToken)
        expect(received.status, received.text).toBe(200)
        expect(received.body.data.status).toBe('completed')
        expect(received.body.data.currentStage).toBe('review-rating')
        // creator avatar is hydrated onto the order (null here — the test creator has none)
        expect(received.body.data).toHaveProperty('creatorAvatar')

        // completion notifies the creator and credits their order-completed quest
        const completedNotes = (await UserNotification.query().where({ userId: creatorUserId, type: 'ORDER_COMPLETED' }).get()).all()
        expect(completedNotes).toHaveLength(1)
        const gam = await apiRequest(app).get('/api/me/gamification').auth(creatorToken)
        expect(gam.body.data.claimable).toContain('fx-d-milestone')
    })

    it('blocks non-participants and premature receipt', async () => {
        const order = await acceptedOrder()

        // receipt before delivery is rejected
        const early = await apiRequest(app).patch(`/api/orders/${order.id}/received`).auth(clientToken)
        expect(early.status).toBe(422)

        // an unrelated creator cannot view the order
        const stranger = await creatorToken_()
        const forbidden = await apiRequest(app).get(`/api/orders/${order.id}`).auth(stranger)
        expect(forbidden.status).toBe(403)
    })
})
