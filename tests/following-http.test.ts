import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Follow } from 'src/app/models/Follow'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

let clientToken = ''
let clientId = ''
let tailorToken = ''
let tailorProfileId = ''
const userIds: string[] = []

async function makeUser (role: 'client' | 'tailor', last: string): Promise<User> {
    const user = await new User().fill({
        firstName: role === 'tailor' ? 'Esther' : 'Amina',
        lastName: `${last} ${randomUUID().slice(0, 8)}`,
        email: `fl-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    return user
}

describe('Following HTTP', () => {
    beforeAll(async () => {
        const client = await makeUser('client', 'Client')
        await new ClientProfile().fill({ userId: client.id }).save()
        clientId = client.id
        clientToken = (await auth.create(client)).token

        const tailor = await makeUser('tailor', 'Maker')
        const profile = await new TailorProfile().fill({
            userId: tailor.id, specialisms: [], rating: 0, reviewCount: 0,
        }).save()
        tailorProfileId = profile.id
        tailorToken = (await auth.create(tailor)).token
    })

    afterEach(async () => {
        await Follow.query().where({ followerId: clientId }).delete()
    })

    afterAll(async () => {
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = 0
    })

    it('follows and unfollows a tailor with DB-derived counts and viewer state', async () => {
        // baseline: not following
        const before = await apiRequest(app).get(`/api/tailors/${tailorProfileId}`).auth(clientToken)
        expect(before.status, before.text).toBe(200)
        expect(before.body.data.following).toBe(false)
        const baseCount = before.body.data.followerCount

        // follow → idempotent
        const follow = await apiRequest(app).post(`/api/tailors/${tailorProfileId}/follow`).auth(clientToken)
        expect([200, 201]).toContain(follow.status)
        expect(follow.body.data.following).toBe(true)
        expect(follow.body.data.followerCount).toBe(baseCount + 1)

        const again = await apiRequest(app).post(`/api/tailors/${tailorProfileId}/follow`).auth(clientToken)
        expect(again.body.data.followerCount).toBe(baseCount + 1) // no double-follow

        // profile now reflects following + the higher count
        const after = await apiRequest(app).get(`/api/tailors/${tailorProfileId}`).auth(clientToken)
        expect(after.body.data.following).toBe(true)
        expect(after.body.data.followerCount).toBe(baseCount + 1)

        // listed (paginated) under my followed tailors, with stats
        const following = await apiRequest(app).get('/api/me/following').auth(clientToken)
        expect(following.status, following.text).toBe(200)
        const followed = following.body.data.find((c: { id: string }) => c.id === tailorProfileId)
        expect(followed).toBeTruthy()
        expect(followed.following).toBe(true)

        // unfollow
        const unfollow = await apiRequest(app).delete(`/api/tailors/${tailorProfileId}/follow`).auth(clientToken)
        expect(unfollow.body.data.following).toBe(false)
        expect(unfollow.body.data.followerCount).toBe(baseCount)
    })

    it('rejects following yourself', async () => {
        const selfFollow = await apiRequest(app).post(`/api/tailors/${tailorProfileId}/follow`).auth(tailorToken)
        expect(selfFollow.status).toBe(422)
    })
})
