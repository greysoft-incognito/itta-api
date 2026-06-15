import { afterEach, describe, expect, it } from 'vitest'

import { FashionId } from 'src/app/models/FashionId'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const productIds: string[] = []
const listingIds: string[] = []

describe('Fashion ID resolution for marketplace products', () => {
    afterEach(async () => {
        for (const id of listingIds) await MarketListing.query().where({ id }).delete()
        for (const id of productIds) {
            await FashionId.query().where({ resourceId: id }).delete()
            await ReadyMadeProduct.query().where({ id }).delete()
        }
        for (const id of userIds) await User.query().where({ id }).delete()
        userIds.length = productIds.length = listingIds.length = 0
    })

    it('resolves a ready-made product through the listing() morph relation', async () => {
        const seller = await new User().fill({
            firstName: 'Fid', lastName: 'Seller', email: `fid-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'creator',
        }).save()
        userIds.push(seller.id)

        const product = await new ReadyMadeProduct().fill({ name: `Tunic ${randomUUID()}`, price: 12000, stock: 3 } as never).save()
        productIds.push(product.id)
        const listing = await new MarketListing().fill({
            userId: seller.id, kind: 'ready-made', listableType: 'ReadyMadeProduct', listableId: product.id,
            name: product.getAttribute('name'), price: 12000, soldCount: 0,
        }).save()
        listingIds.push(listing.id)

        // The inverse morph resolves the listing directly from the detail record.
        const viaRelation = await product.listing().first()
        expect(viaRelation?.id).toBe(listing.id)

        // The Fashion ID is auto-allocated by HasFashionId on create.
        await product.load('fashionId')
        const value = (product.getAttribute('fashionId') as FashionId).getAttribute('value')
        expect(value).toBeTruthy()

        const res = await apiRequest(app).get(`/api/fashion-id/${value}`)
        expect(res.status).toBe(200)
        expect(res.body.data.type).toBe('ready_made')
        expect(res.body.data.resource).toBeTruthy()
    })
})
