import { afterEach, describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const postIds: string[] = []
const clientIds: string[] = []

async function freshClient () {
    const user = await new User().fill({
        firstName: 'Posty', lastName: 'Client',
        email: `post-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    clientIds.push(user.id)

    return (await auth.create(user)).token
}

// auth.create issues a JWT keyed on (sub, iat-seconds); re-creating for the same
// seeded user within a second yields an identical token (unique-violation). Cache
// one token per creator for the whole file.
const tokenCache = new Map<string, string>()
async function seededCreatorToken (email: string) {
    if (tokenCache.has(email)) return tokenCache.get(email)!
    const user = await User.query().where({ email }).firstOrFail()
    const token = (await auth.create(user)).token
    tokenCache.set(email, token)

    return token
}

describe('Public sew posts + bidding HTTP', () => {
    afterEach(async () => {
        for (const id of postIds) {
            await Job.query().where({ postId: id }).delete()
            await Bid.query().where({ postId: id }).delete()
            await SewRequest.query().where({ id }).delete()
        }
        for (const id of clientIds) await User.query().where({ id }).delete()
        postIds.length = clientIds.length = 0
    })

    it('runs the post → bid → accept lifecycle transactionally', async () => {
        const client = await freshClient()
        const esther = await seededCreatorToken('esther@example.com')
        const kelechi = await seededCreatorToken('kelechi@example.com')

        // create a public post
        const created = await apiRequest(app).post('/api/sew-posts').auth(client).send({
            body: 'Aso-oke bridal set, soft silhouettes with gold accents.',
            tags: ['Bridal', 'Aso-Oke'],
            budget: { kind: 'fixed', amount: 65000 },
            desiredDeliveryDays: 28,
            location: 'Lagos',
        })
        expect(created.status, created.text).toBe(201)
        expect(created.body.data.status).toBe('open')
        expect(created.body.data.fashionId).toMatch(/^ITT-P-/)
        expect(created.body.data.bidCount).toBe(0)
        const postId = created.body.data.id
        postIds.push(postId)

        // it shows in the public list
        const list = await apiRequest(app).get('/api/sew-posts?tag=Bridal')
        expect(list.body.data.some((p: { id: string }) => p.id === postId)).toBe(true)

        // two creators bid
        const bid1 = await apiRequest(app).post(`/api/sew-posts/${postId}/bids`).auth(esther).send({
            amount: 60000, estimatedDays: 18, message: 'Specialist in bridal aso-oke.',
        })
        expect(bid1.status, bid1.text).toBe(201)
        expect(bid1.body.data.status).toBe('pending')
        expect(bid1.body.data.creatorName).toBeTruthy()
        expect(bid1.body.data.fashionId).toMatch(/^ITT-P-/)
        const bid1Id = bid1.body.data.id

        const bid2 = await apiRequest(app).post(`/api/sew-posts/${postId}/bids`).auth(kelechi).send({
            amount: 58000, estimatedDays: 21, message: 'Includes fabric sourcing.',
        })
        expect(bid2.status).toBe(201)
        const bid2Id = bid2.body.data.id

        // one active bid per creator
        const duplicate = await apiRequest(app).post(`/api/sew-posts/${postId}/bids`).auth(esther).send({
            amount: 61000, estimatedDays: 17, message: 'Revised.',
        })
        expect(duplicate.status).toBe(409)

        // owner sees both bids
        const bids = await apiRequest(app).get(`/api/sew-posts/${postId}/bids`).auth(client)
        expect(bids.body.data).toHaveLength(2)

        // shortlist then accept the first bid
        const shortlisted = await apiRequest(app).patch(`/api/bids/${bid1Id}/shortlist`).auth(client)
        expect(shortlisted.body.data.status).toBe('shortlisted')

        const accepted = await apiRequest(app).post(`/api/bids/${bid1Id}/accept`).auth(client).send({ hardStopDate: '2026-09-01' })
        expect([200, 201]).toContain(accepted.status)
        expect(accepted.body.data.bid.status).toBe('accepted')
        expect(accepted.body.data.order).toBeTruthy()
        expect(accepted.body.data.order.price).toBe(60000)
        expect(accepted.body.data.order.status).toBe('active')
        const orderId = accepted.body.data.order.id

        // sibling auto-declined, post closed
        expect((await Bid.query().find(bid2Id))?.status).toBe('declined')
        expect((await SewRequest.query().find(postId))?.status).toBe('closed')

        // acceptance is idempotent — same order, no duplicate
        const again = await apiRequest(app).post(`/api/bids/${bid1Id}/accept`).auth(client).send({})
        expect([200, 201]).toContain(again.status)
        expect(again.body.data.order.id).toBe(orderId)
        expect(await Job.query().where({ postId }).count()).toBe(1)

        // post is closed to further bids
        const lateBid = await apiRequest(app).post(`/api/sew-posts/${postId}/bids`).auth(kelechi).send({
            amount: 50000, estimatedDays: 20, message: 'Late.',
        })
        expect(lateBid.status).toBe(422)
    })

    it('enforces bid gates and authorization', async () => {
        const client = await freshClient()
        const esther = await seededCreatorToken('esther@example.com')

        // a gate no creator can satisfy
        const gated = await apiRequest(app).post('/api/sew-posts').auth(client).send({
            body: 'Gated couture commission.',
            tags: ['Couture'],
            budget: { kind: 'open' },
            bidGates: { minCompletedJobs: 999999 },
        })
        expect(gated.status, gated.text).toBe(201)
        const gatedId = gated.body.data.id
        postIds.push(gatedId)

        const blocked = await apiRequest(app).post(`/api/sew-posts/${gatedId}/bids`).auth(esther).send({
            amount: 40000, estimatedDays: 20, message: 'Let me in.',
        })
        expect(blocked.status).toBe(403)

        // a client cannot place a bid (creator-only)
        const wrongRole = await apiRequest(app).post(`/api/sew-posts/${gatedId}/bids`).auth(client).send({
            amount: 40000, estimatedDays: 20, message: 'x',
        })
        expect(wrongRole.status).toBe(403)

        // a non-owner cannot accept a bid on someone else's post
        const otherClient = await freshClient()
        const openPost = await apiRequest(app).post('/api/sew-posts').auth(client).send({
            body: 'Open commission.', tags: [], budget: { kind: 'open' },
        })
        postIds.push(openPost.body.data.id)
        const bid = await apiRequest(app).post(`/api/sew-posts/${openPost.body.data.id}/bids`).auth(esther).send({
            amount: 30000, estimatedDays: 10, message: 'ok',
        })
        const forbidden = await apiRequest(app).post(`/api/bids/${bid.body.data.id}/accept`).auth(otherClient).send({})
        expect(forbidden.status).toBe(403)
    })
})
