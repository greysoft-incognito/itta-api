import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { CartItem } from 'src/app/models/CartItem'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const listingIds: string[] = []

async function makeUser () {
    const model = await new User().fill({
        firstName: 'Cart', lastName: 'shopper', email: `cart-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function makeListing (sellerId: string, price: number, stock: number | null) {
    const detail = await new ReadyMadeProduct().fill({ name: `prod-${randomUUID()}`, price, stock } as never).save()
    const model = await new MarketListing().fill({
        userId: sellerId, kind: 'ready-made', listableType: 'ReadyMadeProduct',
        listableId: detail.id, name: detail.getAttribute('name'), price, soldCount: 0,
    }).save()
    listingIds.push(model.id)

    return model.id
}

describe('Marketplace cart HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) await CartItem.query().where({ userId: id }).delete()
        for (const id of listingIds) {
            const l = await MarketListing.query().find(id)
            if (!l) continue
            await ReadyMadeProduct.query().where({ id: l.listableId }).delete()
            await l.delete()
        }
        for (const id of userIds) await User.query().where({ id }).delete()
        listingIds.length = userIds.length = 0
    })

    it('adds, increments, lists with subtotal, updates, removes, and clears', async () => {
        const { token } = await makeUser()
        const seller = await makeUser()
        const listingId = await makeListing(seller.model.id, 5000, 10)

        // empty cart
        const empty = await apiRequest(app).get('/api/me/cart').auth(token)
        expect(empty.status).toBe(200)
        expect(empty.body.data).toMatchObject({ items: [], subtotal: 0, count: 0 })

        // add qty 2
        const add = await apiRequest(app).post('/api/me/cart/items').auth(token).send({ listingId, quantity: 2 })
        expect(add.status, add.text).toBe(201)
        expect(add.body.data.count).toBe(2)
        expect(add.body.data.subtotal).toBe(10000)
        const itemId: string = add.body.data.items[0].id

        // re-add same listing → increments, not a second line
        const again = await apiRequest(app).post('/api/me/cart/items').auth(token).send({ listingId, quantity: 1 })
        expect(again.body.data.items).toHaveLength(1)
        expect(again.body.data.count).toBe(3)

        // update qty
        const upd = await apiRequest(app).patch(`/api/me/cart/items/${itemId}`).auth(token).send({ quantity: 5 })
        expect(upd.body.data.count).toBe(5)
        expect(upd.body.data.subtotal).toBe(25000)

        // remove
        const rm = await apiRequest(app).delete(`/api/me/cart/items/${itemId}`).auth(token)
        expect(rm.status).toBe(200)
        expect(rm.body.data.items).toHaveLength(0)
    })

    it('keeps different variants as separate lines and clears the cart', async () => {
        const { token } = await makeUser()
        const seller = await makeUser()
        const listingId = await makeListing(seller.model.id, 2000, null)

        await apiRequest(app).post('/api/me/cart/items').auth(token).send({ listingId, variant: { size: 'M' } })
        const two = await apiRequest(app).post('/api/me/cart/items').auth(token).send({ listingId, variant: { size: 'L' } })
        expect(two.body.data.items).toHaveLength(2)

        const cleared = await apiRequest(app).delete('/api/me/cart').auth(token)
        expect(cleared.status).toBe(200)
        expect(cleared.body.data.items).toHaveLength(0)
    })

    it('flags an out-of-stock line as unavailable and excludes it from subtotal', async () => {
        const { token } = await makeUser()
        const seller = await makeUser()
        const listingId = await makeListing(seller.model.id, 4000, 1)

        const add = await apiRequest(app).post('/api/me/cart/items').auth(token).send({ listingId, quantity: 3 })
        expect(add.body.data.items[0].available).toBe(false)
        expect(add.body.data.subtotal).toBe(0)
        expect(add.body.data.count).toBe(0)
    })

    it('rejects another user managing my cart item', async () => {
        const a = await makeUser()
        const b = await makeUser()
        const seller = await makeUser()
        const listingId = await makeListing(seller.model.id, 1000, null)

        const add = await apiRequest(app).post('/api/me/cart/items').auth(a.token).send({ listingId })
        const itemId: string = add.body.data.items[0].id

        const cross = await apiRequest(app).delete(`/api/me/cart/items/${itemId}`).auth(b.token)
        expect(cross.status).toBe(404)
    })
})
