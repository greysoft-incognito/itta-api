import { afterEach, describe, expect, it } from 'vitest'

import { Collection } from 'src/app/models/Collection'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const slugs: string[] = []
const userIds: string[] = []

async function seedCollection (over: Partial<Record<string, unknown>> = {}) {
    const slug = `test-${randomUUID().slice(0, 8)}`
    slugs.push(slug)
    
return new Collection().fill({
        slug, title: 'Test Edit', subtitle: 'A test collection', tagLabel: 'Spotlight', tagTone: 'gold',
        items: [{ kind: 'design', id: 'd1', preview: { title: 'Look', price: 50000 } }],
        position: 0, published: true, ...over,
    }).save()
}

async function admin () {
    const model = await new User().fill({
        firstName: 'Col', lastName: 'Admin', email: `cadm-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'admin',
    }).save()
    userIds.push(model.id)
    
return (await auth.create(model)).token
}

describe('Collections HTTP', () => {
    afterEach(async () => {
        for (const s of slugs) await Collection.query().where({ slug: s }).delete()
        for (const id of userIds) await User.query().where({ id }).delete()
        slugs.length = userIds.length = 0
    })

    it('lists published collections and fetches one by slug', async () => {
        const c = await seedCollection()
        await seedCollection({ published: false })

        const index = await apiRequest(app).get('/api/collections')
        expect(index.status, index.text).toBe(200)
        expect(index.body.data.some((x: { slug: string }) => x.slug === c.slug)).toBe(true)
        // Unpublished ones are hidden.
        expect(index.body.data.some((x: { slug: string }) => x.slug === slugs[1])).toBe(false)

        const detail = await apiRequest(app).get(`/api/collections/${c.slug}`)
        expect(detail.status).toBe(200)
        expect(detail.body.data).toMatchObject({ slug: c.slug, title: 'Test Edit' })
        expect(detail.body.data.items[0]).toMatchObject({ kind: 'design', id: 'd1' })

        const missing = await apiRequest(app).get('/api/collections/does-not-exist')
        expect(missing.status).toBe(404)
    })

    it('lets an admin create, update, and delete a collection', async () => {
        const token = await admin()
        const slug = `adm-${randomUUID().slice(0, 8)}`
        slugs.push(slug)

        const created = await apiRequest(app).post('/api/admin/collections').auth(token).send({
            slug, title: 'Admin Edit', tagLabel: 'Spotlight',
            items: [{ kind: 'design', id: 'x1' }],
        })
        expect([200, 201], created.text).toContain(created.status)
        expect(created.body.data).toMatchObject({ slug, title: 'Admin Edit' })

        const updated = await apiRequest(app).patch(`/api/admin/collections/${slug}`).auth(token)
            .send({ title: 'Renamed Edit' })
        expect(updated.status).toBe(200)
        expect(updated.body.data.title).toBe('Renamed Edit')

        const del = await apiRequest(app).delete(`/api/admin/collections/${slug}`).auth(token)
        expect(del.status).toBe(200)
        expect((await apiRequest(app).get(`/api/collections/${slug}`)).status).toBe(404)
    })
})
