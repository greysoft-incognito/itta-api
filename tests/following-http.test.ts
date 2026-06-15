import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Follow } from 'src/app/models/Follow'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

let clientToken = ''
let clientId = ''
let creatorProfileId = ''

async function tokenFor (email: string) {
    const user = await User.query().where({ email }).firstOrFail()

    return { user, token: (await auth.create(user)).token }
}

describe('Following HTTP', () => {
    beforeAll(async () => {
        const client = await tokenFor('amina@example.com')
        clientToken = client.token
        clientId = client.user.id
        const esther = await User.query().where({ email: 'esther@example.com' }).firstOrFail()
        creatorProfileId = (await CreatorProfile.query().where({ userId: esther.id }).firstOrFail()).id
    })

    afterEach(async () => {
        await Follow.query().where({ followerId: clientId }).delete()
    })

    it('follows and unfollows a creator with DB-derived counts and viewer state', async () => {
        // baseline: not following
        const before = await apiRequest(app).get(`/api/creators/${creatorProfileId}`).auth(clientToken)
        expect(before.status, before.text).toBe(200)
        expect(before.body.data.following).toBe(false)
        const baseCount = before.body.data.followerCount

        // follow → idempotent
        const follow = await apiRequest(app).post(`/api/creators/${creatorProfileId}/follow`).auth(clientToken)
        expect([200, 201]).toContain(follow.status)
        expect(follow.body.data.following).toBe(true)
        expect(follow.body.data.followerCount).toBe(baseCount + 1)

        const again = await apiRequest(app).post(`/api/creators/${creatorProfileId}/follow`).auth(clientToken)
        expect(again.body.data.followerCount).toBe(baseCount + 1) // no double-follow

        // profile now reflects following + the higher count
        const after = await apiRequest(app).get(`/api/creators/${creatorProfileId}`).auth(clientToken)
        expect(after.body.data.following).toBe(true)
        expect(after.body.data.followerCount).toBe(baseCount + 1)

        // listed (paginated) under my followed creators, with stats
        const following = await apiRequest(app).get('/api/me/following').auth(clientToken)
        expect(following.status, following.text).toBe(200)
        const followed = following.body.data.find((c: { id: string }) => c.id === creatorProfileId)
        expect(followed).toBeTruthy()
        expect(followed.following).toBe(true)

        // unfollow
        const unfollow = await apiRequest(app).delete(`/api/creators/${creatorProfileId}/follow`).auth(clientToken)
        expect(unfollow.body.data.following).toBe(false)
        expect(unfollow.body.data.followerCount).toBe(baseCount)
    })

    it('rejects following yourself', async () => {
        const ownProfile = creatorProfileId
        const esther = await tokenFor('esther@example.com')
        const selfFollow = await apiRequest(app).post(`/api/creators/${ownProfile}/follow`).auth(esther.token)
        expect(selfFollow.status).toBe(422)
    })
})
