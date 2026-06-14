import { afterEach, describe, expect, it } from 'vitest'

import { Design } from 'src/app/models/Design'
import { Hash } from '@arkstack/common'
import { ProductReview } from 'src/app/models/ProductReview'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const created: { creatorId?: string, clientId?: string, designId?: string } = {}

async function makeUser (role: 'client' | 'creator', first: string) {
    const user = await new User().fill({
        firstName: first,
        lastName: 'Reviewer',
        email: `rev-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role,
    }).save()

    return user
}

describe('Product reviews HTTP', () => {
    afterEach(async () => {
        if (created.designId) await ProductReview.query()
            .where({ reviewableType: 'Design', reviewableId: created.designId }).delete()
        if (created.designId) await (await Design.query().find(created.designId))?.delete()
        if (created.clientId) await (await User.query().find(created.clientId))?.delete()
        if (created.creatorId) await (await User.query().find(created.creatorId))?.delete()
        created.creatorId = created.clientId = created.designId = undefined
    })

    it('creates, lists, aggregates and de-duplicates product reviews', async () => {
        const creator = await makeUser('creator', 'Esther')
        created.creatorId = creator.id
        const client = await makeUser('client', 'Tunde')
        created.clientId = client.id
        const token = (await auth.create(client)).token

        const design = await new Design().fill({
            userId: creator.id,
            designerName: creator.getAttribute('name'),
            title: `Reviewable ${randomUUID().slice(0, 6)}`,
            price: 45000,
        }).save()
        await design.makeFashionId()
        created.designId = design.id

        const path = `/api/products/design/${design.id}/reviews`

        // anonymous cannot review
        const anon = await apiRequest(app).post(path).send({ rating: 5, body: 'nice' })
        expect(anon.status).toBe(401)

        const create = await apiRequest(app).post(path).auth(token).send({ rating: 5, body: 'Flawless agbada.' })
        expect(create.status, create.text).toBe(201)
        expect(create.body.data.productId).toBe(design.id)
        expect(create.body.data.rating).toBe(5)
        expect(create.body.data.userName).toContain('Tunde')
        expect(create.body.data.userInitials).toMatch(/^[A-Z]{1,2}$/)

        const list = await apiRequest(app).get(path)
        expect(list.status).toBe(200)
        expect(list.body.data).toHaveLength(1)
        expect(list.body.data[0].body).toBe('Flawless agbada.')

        // aggregate landed on the design
        const designAfter = await apiRequest(app).get(`/api/designs/${design.id}`)
        expect(designAfter.body.data.rating).toBe(5)
        expect(designAfter.body.data.reviewCount).toBe(1)

        // same user reviewing again edits, not duplicates
        const second = await apiRequest(app).post(path).auth(token).send({ rating: 3, body: 'Revised.' })
        expect(second.status).toBe(201)

        const listAfter = await apiRequest(app).get(path)
        expect(listAfter.body.data).toHaveLength(1)
        expect(listAfter.body.data[0].rating).toBe(3)

        const designFinal = await apiRequest(app).get(`/api/designs/${design.id}`)
        expect(designFinal.body.data.rating).toBe(3)
        expect(designFinal.body.data.reviewCount).toBe(1)
    })
})
