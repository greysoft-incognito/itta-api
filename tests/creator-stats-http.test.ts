import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { OrderReview } from 'src/app/models/OrderReview'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createOrder } from 'src/app/support/create-order'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const orderIds: string[] = []

async function party (role: 'client' | 'creator') {
    const user = await new User().fill({
        firstName: 'Stat', lastName: role, email: `stat-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    const profile = role === 'creator'
        ? await new CreatorProfile().fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 }).save()
        : await new ClientProfile().fill({ userId: user.id }).save()

    return { user, profileId: profile.id, token: (await auth.create(user)).token }
}

describe('Creator stats + review filters HTTP', () => {
    afterEach(async () => {
        for (const id of orderIds) {
            await OrderReview.query().where({ orderId: id }).delete()
            await Job.query().where({ id }).delete()
        }
        for (const id of userIds) {
            await CreatorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        orderIds.length = userIds.length = 0
    })

    it('serves a rating breakdown and filterable reviews', async () => {
        const client = await party('client')
        const creator = await party('creator')

        const order = await createOrder({
            title: 'Agbada', price: 50000, clientProfileId: client.profileId, creatorProfileId: creator.profileId,
            clientName: 'Stat client', creatorName: 'Stat creator', promisedDays: 10,
        })
        await order.fill({ status: 'completed', deliveredDate: new Date().toISOString() }).save()
        orderIds.push(order.id)

        // client leaves a 5-star review (recomputes aggregates)
        const review = await apiRequest(app).post(`/api/orders/${order.id}/reviews`).auth(client.token)
            .send({ rating: 5, body: 'Outstanding craftsmanship, very happy.', garmentTag: 'Agbada' })
        expect(review.status, review.text).toBe(201)

        // stats: rating breakdown 5→1
        const stats = await apiRequest(app).get(`/api/creators/${creator.profileId}/stats`)
        expect(stats.status, stats.text).toBe(200)
        expect(stats.body.data.rating).toBe(5)
        expect(stats.body.data.reviewCount).toBe(1)
        expect(stats.body.data.ratingBreakdown).toEqual([1, 0, 0, 0, 0])

        // review filters
        const fiveStar = await apiRequest(app).get(`/api/creators/${creator.profileId}/reviews?rating=5`)
        expect(fiveStar.body.data).toHaveLength(1)
        const fourStar = await apiRequest(app).get(`/api/creators/${creator.profileId}/reviews?rating=4`)
        expect(fourStar.body.data).toHaveLength(0)
        const byGarment = await apiRequest(app).get(`/api/creators/${creator.profileId}/reviews?garmentTag=Agbada`)
        expect(byGarment.body.data).toHaveLength(1)
        const unreplied = await apiRequest(app).get(`/api/creators/${creator.profileId}/reviews?replied=false`)
        expect(unreplied.body.data).toHaveLength(1)
    })
})
