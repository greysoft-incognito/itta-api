import { afterEach, describe, expect, it } from 'vitest'

import { Design } from 'src/app/models/Design'
import { Hash } from '@arkstack/common'
import { Like } from 'src/app/models/Like'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const created: { creatorId?: string, clientId?: string, designId?: string } = {}

async function makeUser (role: 'client' | 'creator') {
    return await new User().fill({
        firstName: role === 'client' ? 'Amina' : 'Esther',
        lastName: 'Saver',
        email: `save-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role,
    }).save()
}

describe('Saved items HTTP', () => {
    afterEach(async () => {
        if (created.designId) await Like.query().where({ likeableId: created.designId }).delete()
        if (created.designId) await (await Design.query().find(created.designId))?.delete()
        if (created.clientId) await (await User.query().find(created.clientId))?.delete()
        if (created.creatorId) await (await User.query().find(created.creatorId))?.delete()
        created.creatorId = created.clientId = created.designId = undefined
    })

    it('lists a design after it is saved, and drops it after unsave (idempotent)', async () => {
        const creator = await makeUser('creator')
        created.creatorId = creator.id
        const client = await makeUser('client')
        created.clientId = client.id
        const token = (await auth.create(client)).token

        const design = await new Design().fill({
            userId: creator.id,
            designerName: creator.getAttribute('name'),
            title: `Saveable ${randomUUID().slice(0, 6)}`,
            price: 45000,
        }).save()
        await design.makeFashionId()
        created.designId = design.id

        // initially empty
        const empty = await apiRequest(app).get('/api/me/saved/designs').auth(token)
        expect(empty.status, empty.text).toBe(200)
        expect(empty.body.data.find((d: { id: string }) => d.id === design.id)).toBeUndefined()

        // save (idempotent: twice = still one)
        await apiRequest(app).post(`/api/designs/${design.id}/likes`).auth(token)
        await apiRequest(app).post(`/api/designs/${design.id}/likes`).auth(token)

        const saved = await apiRequest(app).get('/api/me/saved/designs').auth(token)
        expect(saved.status).toBe(200)
        const item = saved.body.data.find((d: { id: string }) => d.id === design.id)
        expect(item).toBeDefined()
        expect(item.bookmarked).toBe(true)
        expect(await Like.query().where({ likeableId: design.id }).count()).toBe(1)

        // unsave
        await apiRequest(app).delete(`/api/designs/${design.id}/likes`).auth(token)

        const after = await apiRequest(app).get('/api/me/saved/designs').auth(token)
        expect(after.body.data.find((d: { id: string }) => d.id === design.id)).toBeUndefined()
    })
})
