import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { PortfolioItem } from 'src/app/models/PortfolioItem'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
let creatorToken = ''
let creatorProfileId = ''
let clientToken = ''

async function make (role: 'client' | 'creator') {
    const user = await new User().fill({
        firstName: 'Port', lastName: role, email: `port-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    return user
}

describe('Creator portfolio HTTP', () => {
    beforeAll(async () => {
        const creator = await make('creator')
        creatorProfileId = (await new CreatorProfile().fill({ userId: creator.id, specialisms: [], rating: 0 }).save()).id
        creatorToken = (await auth.create(creator)).token
        clientToken = (await auth.create(await make('client'))).token
    })

    afterAll(async () => {
        await PortfolioItem.query().where({ creatorId: creatorProfileId }).delete()
        for (const id of userIds) {
            await CreatorProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
    })

    it('creates, lists, reorders, and deletes portfolio pieces with ownership', async () => {
        // a client cannot post to the creator portfolio
        const forbidden = await apiRequest(app).post('/api/me/portfolio').auth(clientToken).send({ caption: 'nope' })
        expect(forbidden.status).toBe(403)

        // create three pieces — they append in order
        const ids: string[] = []
        for (const tag of ['Agbada', 'Kaftan', 'Gown']) {
            const res = await apiRequest(app).post('/api/me/portfolio').auth(creatorToken)
                .send({ swatch: 'linear-gradient(#000,#fff)', garmentTag: tag, caption: `${tag} piece` })
            expect(res.status, res.text).toBe(201)
            expect(res.body.data.creatorId).toBe(creatorProfileId)
            ids.push(res.body.data.id)
        }

        // public list in display order
        const list = await apiRequest(app).get(`/api/creators/${creatorProfileId}/portfolio`)
        expect(list.status, list.text).toBe(200)
        expect(list.body.data.map((p: { garmentTag: string }) => p.garmentTag)).toEqual(['Agbada', 'Kaftan', 'Gown'])

        // reorder (reverse)
        const reorder = await apiRequest(app).patch('/api/me/portfolio/reorder').auth(creatorToken)
            .send({ order: [ids[2], ids[1], ids[0]] })
        expect(reorder.status, reorder.text).toBe(200)
        expect(reorder.body.data.map((p: { garmentTag: string }) => p.garmentTag)).toEqual(['Gown', 'Kaftan', 'Agbada'])

        // update a piece
        const updated = await apiRequest(app).patch(`/api/me/portfolio/${ids[0]}`).auth(creatorToken).send({ caption: 'Updated caption' })
        expect(updated.status, updated.text).toBe(200)
        expect(updated.body.data.caption).toBe('Updated caption')

        // delete one → two remain
        const removed = await apiRequest(app).delete(`/api/me/portfolio/${ids[0]}`).auth(creatorToken)
        expect(removed.status).toBe(204)
        const after = await apiRequest(app).get(`/api/creators/${creatorProfileId}/portfolio`)
        expect(after.body.data).toHaveLength(2)
    })

    it('credits the publish-portfolio gamification quest', async () => {
        // Publishing a piece emits the `portfolio-published` value event, which
        // makes the milestone quest claimable for the creator.
        await apiRequest(app).post('/api/me/portfolio').auth(creatorToken)
            .send({ swatch: 'linear-gradient(#111,#eee)', garmentTag: 'Buba', caption: 'Buba piece' })

        const gam = await apiRequest(app).get('/api/me/gamification').auth(creatorToken)
        expect(gam.status, gam.text).toBe(200)
        expect(gam.body.data.claimable).toContain('fx-m-portfolio')
    })
})
