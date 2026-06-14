import { afterEach, describe, expect, it } from 'vitest'

import { Design } from 'src/app/models/Design'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const ids: { users: string[], designs: string[] } = { users: [], designs: [] }

async function creator (lastName: string) {
    const user = await new User().fill({
        firstName: 'Search', lastName,
        email: `search-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'creator',
    }).save()
    ids.users.push(user.id)

    return { user, token: (await auth.create(user)).token }
}

describe('Full-text search HTTP', () => {
    afterEach(async () => {
        for (const id of ids.designs) await Design.query().where({ id }).delete()
        for (const id of ids.users) await User.query().where({ id }).delete()
        ids.users = []
        ids.designs = []
    })

    it('matches designs on any indexed field and survives a later update', async () => {
        const { user, token } = await creator('Designer')
        const token1 = `zephyrwicket${randomUUID().slice(0, 6)}` // unlikely to appear in seed data
        const token2 = `marigoldweave${randomUUID().slice(0, 6)}`

        const dz = await new Design().fill({
            userId: user.id, title: `Gown ${token1}`, price: 90000, description: `Lined with ${token2}.`,
        }).save()
        await dz.makeFashionId()
        ids.designs.push(dz.id)

        // title token
        const byTitle = await apiRequest(app).get(`/api/designs?search=${token1}`)
        expect(byTitle.status, byTitle.text).toBe(200)
        expect(byTitle.body.data.map((d: { id: string }) => d.id)).toContain(dz.id)

        // description-only token (proves multi-field indexing)
        const byDescription = await apiRequest(app).get(`/api/designs?search=${token2}`)
        expect(byDescription.body.data.map((d: { id: string }) => d.id)).toContain(dz.id)

        // an unrelated query does not match
        const miss = await apiRequest(app).get('/api/designs?search=nonexistentqwertyterm')
        expect(miss.body.data.map((d: { id: string }) => d.id)).not.toContain(dz.id)

        // updating a Reviewable design must not try to persist computed columns
        const updated = await apiRequest(app).put(`/api/designs/${dz.id}`).auth(token).send({ title: `Gown ${token1} Deluxe` })
        expect(updated.status, updated.text).toBe(200)
        expect(updated.body.data.title).toBe(`Gown ${token1} Deluxe`)
    })

    it('searches creators by name', async () => {
        // Use seeded creator profiles: pick one, then search by its first-name token.
        const all = await apiRequest(app).get('/api/creators')
        expect(all.status, all.text).toBe(200)
        const sample = all.body.data.find((c: { name?: string }) => (c.name ?? '').trim().length > 0)
        expect(sample, 'expected at least one seeded creator').toBeTruthy()

        const term = String(sample.name).split(' ')[0]
        const hit = await apiRequest(app).get(`/api/creators?search=${encodeURIComponent(term)}`)
        expect(hit.status, hit.text).toBe(200)
        expect(hit.body.data.some((c: { name?: string }) => String(c.name ?? '').includes(term))).toBe(true)
    })
})
