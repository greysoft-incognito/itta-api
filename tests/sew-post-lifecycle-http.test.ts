import { afterEach, describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { SewRequest } from 'src/app/models/SewRequest'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const postIds: string[] = []
const userIds: string[] = []

async function freshClient () {
    const user = await new User().fill({
        firstName: 'Life', lastName: `Cycle ${randomUUID().slice(0, 8)}`,
        email: `life-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(user.id)

    return { user, token: (await auth.create(user)).token }
}

async function freshTailor () {
    const user = await new User().fill({
        firstName: 'Bid', lastName: `Maker ${randomUUID().slice(0, 8)}`,
        email: `lifebid-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'tailor',
    }).save()
    userIds.push(user.id)
    const profile = await new TailorProfile().fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 }).save()

    return { user, token: (await auth.create(user)).token, profileId: profile.id }
}

async function createPost (token: string, body: Record<string, unknown> = {}) {
    const res = await apiRequest(app).post('/api/sew-posts').auth(token).send({
        body: 'Aso-oke bridal set, soft silhouettes with gold accents.',
        budget: { kind: 'fixed', amount: 65000 },
        ...body,
    })
    expect(res.status, res.text).toBe(201)
    postIds.push(res.body.data.id)

    return res.body.data
}

describe('Sew-post lifecycle HTTP', () => {
    afterEach(async () => {
        for (const id of postIds) {
            await Job.query().where({ postId: id }).delete()
            await Bid.query().where({ postId: id }).delete()
            await SewRequest.query().where({ id }).delete()
        }
        for (const id of userIds) await User.query().where({ id }).delete()
        postIds.length = userIds.length = 0
    })

    it('accepts and echoes targetGender + exposes lifecycle fields', async () => {
        const { token } = await freshClient()
        const post = await createPost(token, { targetGender: 'female', tags: ['Bridal'], taggedStyleIds: ['ITT-D-ABC123'] })

        expect(post.targetGender).toBe('female')
        expect(post.state).toBe('open')
        expect(post.closedAt).toBeNull()
        expect(post.acceptedBidId).toBeNull()
        expect(post).toHaveProperty('clientAvatarUrl')
    })

    it('closes then reopens a post, tracking closedAt', async () => {
        const { token } = await freshClient()
        const post = await createPost(token)

        const closed = await apiRequest(app).patch(`/api/sew-posts/${post.id}/close`).auth(token)
        expect(closed.status, closed.text).toBe(200)
        expect(closed.body.data.status).toBe('closed')
        expect(closed.body.data.closedAt).toBeTruthy()

        const reopened = await apiRequest(app).patch(`/api/sew-posts/${post.id}/reopen`).auth(token)
        expect(reopened.status, reopened.text).toBe(200)
        expect(reopened.body.data.status).toBe('open')
        expect(reopened.body.data.closedAt).toBeNull()
    })

    it('deletes an unawarded post but 403s a stranger and 409s once awarded', async () => {
        const { token: owner } = await freshClient()
        const { token: stranger } = await freshClient()
        const tailor = await freshTailor()

        // A stranger cannot delete.
        const post = await createPost(owner)
        const forbidden = await apiRequest(app).delete(`/api/sew-posts/${post.id}`).auth(stranger)
        expect(forbidden.status).toBe(403)

        // Owner can delete an unawarded post.
        const removed = await apiRequest(app).delete(`/api/sew-posts/${post.id}`).auth(owner)
        expect(removed.status, removed.text).toBe(204)
        expect(await SewRequest.query().where({ id: post.id }).first()).toBeNull()

        // A post with an accepted bid cannot be deleted or reopened.
        const awarded = await createPost(owner)
        const bid = await apiRequest(app).post(`/api/sew-posts/${awarded.id}/bids`).auth(tailor.token)
            .send({ amount: 60000, estimatedDays: 14, message: 'On it.' })
        expect(bid.status, bid.text).toBe(201)
        const accept = await apiRequest(app).post(`/api/bids/${bid.body.data.id}/accept`).auth(owner)
        expect([200, 201], accept.text).toContain(accept.status)

        const detail = await apiRequest(app).get(`/api/sew-posts/${awarded.id}`).auth(owner)
        expect(detail.body.data.state).toBe('awarded')
        expect(detail.body.data.acceptedBidId).toBe(bid.body.data.id)

        const blockedDelete = await apiRequest(app).delete(`/api/sew-posts/${awarded.id}`).auth(owner)
        expect(blockedDelete.status).toBe(409)
        const blockedReopen = await apiRequest(app).patch(`/api/sew-posts/${awarded.id}/reopen`).auth(owner)
        expect(blockedReopen.status).toBe(409)
    })

    it('filters the index to posts that carry a visual', async () => {
        const { user, token } = await freshClient()
        const withVisual = await createPost(token, { taggedStyleIds: ['ITT-D-XYZ789'] })
        const noVisual = await createPost(token, { body: 'Plain request, no references at all.' })

        // Scope to this client so seed data doesn't push results out of the page.
        const res = await apiRequest(app).get(`/api/sew-posts?hasVisuals=true&clientId=${user.id}&perPage=100`).auth(token)
        expect(res.status, res.text).toBe(200)
        const ids = res.body.data.map((p: { id: string }) => p.id)
        expect(ids).toContain(withVisual.id)
        expect(ids).not.toContain(noVisual.id)
    })
})
