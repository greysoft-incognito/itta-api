import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { randomUUID } from 'node:crypto'

const created: { userId?: string, productId?: string, listingId?: string } = {}

describe('Marketplace HTTP', () => {
    afterEach(async () => {
        if (created.listingId) await (await MarketListing.query().find(created.listingId))?.delete()
        if (created.productId) await (await ReadyMadeProduct.query().find(created.productId))?.delete()
        if (created.userId) await (await User.query().find(created.userId))?.delete()
        created.userId = created.productId = created.listingId = undefined
    })

    it('serves a unified MarketProduct with eager-loaded listable, Fashion ID, and seller', async () => {
        const tag = randomUUID().slice(0, 8)
        const name = `Test Agbada ${tag}`

        const creator = await new User().fill({
            firstName: 'Esther',
            lastName: `Mkt${tag}`,
            email: `mkt-${tag}@example.com`,
            password: await Hash.make('password123'),
            role: 'creator',
        }).save()
        created.userId = creator.id

        const product = await new ReadyMadeProduct().fill({
            name,
            category: 'Agbada',
            price: 145000,
            sizes: JSON.stringify(['M', 'L']) as never,
            swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
            sellerLocation: 'Lagos',
            rating: 4.8,
            reviewCount: 10,
            soldCount: 20,
        }).save()
        await product.makeFashionId()
        created.productId = product.id

        const listing = await new MarketListing().fill({
            userId: creator.id,
            kind: 'ready-made',
            listableType: 'ReadyMadeProduct',
            listableId: product.id,
            name,
            category: 'Agbada',
            price: 145000,
            sellerLocation: 'Lagos',
            rating: 4.8,
            reviewCount: 10,
            soldCount: 20,
        }).save()
        created.listingId = listing.id

        const list = await apiRequest(app).get(`/api/marketplace?search=${tag}`)
        expect(list.status, list.text).toBe(200)

        const item = list.body.data?.[0]
        expect(item).toBeDefined()
        expect(item.kind).toBe('ready-made')
        expect(item.name).toBe(name)
        expect(item.fashionId).toMatch(/^ITT-R-/)
        expect(item.sellerName).toContain('Esther')
        expect(item.sizes).toEqual(['M', 'L'])
        expect(item.price).toBe(145000)

        const detail = await apiRequest(app).get(`/api/marketplace/${listing.id}`)
        expect(detail.status, detail.text).toBe(200)
        expect(detail.body.data.name).toBe(name)
        expect(detail.body.data.fashionId).toMatch(/^ITT-R-/)
    })
})
