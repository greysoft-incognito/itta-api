import { afterEach, describe, expect, it } from 'vitest'

import { Catalog } from 'src/app/models/Catalog'
import { Design } from 'src/app/models/Design'
import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const ids: { users: string[], catalogId?: string, designId?: string, premiumDesignId?: string } = { users: [] }

async function makeUser (role: 'client' | 'creator') {
    const user = await new User().fill({
        firstName: role === 'creator' ? 'Esther' : 'Amina',
        lastName: 'Premium',
        email: `prem-${randomUUID()}@example.com`,
        password: await Hash.make('password123'),
        role,
    }).save()
    ids.users.push(user.id)

    return user
}

describe('Premium gating HTTP', () => {
    afterEach(async () => {
        if (ids.designId) await (await Design.query().find(ids.designId))?.delete()
        if (ids.premiumDesignId) await (await Design.query().find(ids.premiumDesignId))?.delete()
        if (ids.catalogId) await (await Catalog.query().find(ids.catalogId))?.delete()
        for (const id of ids.users) {
            await Entitlement.query().where({ userId: id }).delete()
            await (await User.query().find(id))?.delete()
        }
        ids.users = []
        ids.catalogId = ids.designId = ids.premiumDesignId = undefined
    })

    it('locks premium catalogs and designs for viewers without Itta Plus', async () => {
        const creator = await makeUser('creator')

        const catalog = await new Catalog().fill({
            userId: creator.id, name: 'Premium Couture', visibility: 'premium',
        }).save()
        await catalog.makeFashionId()
        ids.catalogId = catalog.id

        const design = await new Design().fill({
            userId: creator.id, catalogId: catalog.id, title: 'Catalog Design', price: 90000,
        }).save()
        await design.makeFashionId()
        ids.designId = design.id

        const premium = await new Design().fill({
            userId: creator.id, title: 'Premium Design', price: 120000, isPremium: true,
            images: JSON.stringify(['a.jpg', 'b.jpg']) as never, description: 'Hand-beaded.',
        }).save()
        await premium.makeFashionId()
        ids.premiumDesignId = premium.id

        // anonymous viewer: catalog locked, designs withheld
        const anonCatalog = await apiRequest(app).get(`/api/catalogs/${catalog.id}`)
        expect(anonCatalog.status, anonCatalog.text).toBe(200)
        expect(anonCatalog.body.data.locked).toBe(true)
        expect(anonCatalog.body.data.designs).toBeUndefined()
        expect(anonCatalog.body.data.designCount).toBe(1)

        const anonDesigns = await apiRequest(app).get(`/api/catalogs/${catalog.id}/designs`)
        expect(anonDesigns.status).toBe(403)

        // anonymous viewer: premium design teaser only
        const anonPremium = await apiRequest(app).get(`/api/designs/${premium.id}`)
        expect(anonPremium.status).toBe(200)
        expect(anonPremium.body.data.locked).toBe(true)
        expect(anonPremium.body.data.images).toEqual([])
        expect(anonPremium.body.data.description).toBeNull()
        expect(anonPremium.body.data.title).toBe('Premium Design') // teaser still present

        // owner sees everything
        const ownerToken = (await auth.create(creator)).token
        const ownerCatalog = await apiRequest(app).get(`/api/catalogs/${catalog.id}`).auth(ownerToken)
        expect(ownerCatalog.body.data.locked).toBe(false)
        expect(ownerCatalog.body.data.designs).toHaveLength(1)

        // Itta Plus subscriber sees everything
        const client = await makeUser('client')
        await new Entitlement().fill({
            userId: client.id, plan: 'itta_plus', audience: 'client', status: 'active',
            source: 'admin', activatedAt: new Date(),
        }).save()
        const plusToken = (await auth.create(client)).token

        const plusPremium = await apiRequest(app).get(`/api/designs/${premium.id}`).auth(plusToken)
        expect(plusPremium.body.data.locked).toBe(false)
        expect(plusPremium.body.data.images).toEqual(['a.jpg', 'b.jpg'])
        expect(plusPremium.body.data.description).toBe('Hand-beaded.')
    })
})
