import { afterEach, describe, expect, it } from 'vitest'

import { Accessory } from 'src/app/models/Accessory'
import { Address } from 'src/app/models/Address'
import { Hash } from '@arkstack/common'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { Setting } from 'src/app/models/Setting'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const listingIds: string[] = []

async function makeUser (role: 'client' | 'admin' | 'seller') {
    const model = await new User().fill({
        firstName: 'Comm', lastName: role, email: `comm-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function listing (sellerId: string, price: number) {
    const detail = await new Accessory().fill({ name: `acc-${randomUUID()}`, price, stock: 100 } as never).save()
    const model = await new MarketListing().fill({
        userId: sellerId, kind: 'accessory', listableType: 'Accessory',
        listableId: detail.id, name: detail.getAttribute('name'), price, soldCount: 0,
    }).save()
    listingIds.push(model.id)

    return { listingId: model.id, detailId: detail.id }
}

describe('Commission matrix HTTP', () => {
    afterEach(async () => {
        await Setting.query().whereLike('key', 'commission_bps:%').delete()
        await Setting.query().where({ key: 'platform_fee_bps' }).delete()
        for (const id of listingIds) {
            const l = await MarketListing.query().find(id)
            if (!l) continue
            await Accessory.query().where({ id: l.listableId }).delete()
            await l.delete()
        }
        for (const id of userIds) {
            await MarketplaceOrder.query().where({ buyerId: id }).delete()
            await Address.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        listingIds.length = userIds.length = 0
    })

    it('exposes the per-account commission matrix, defaulting sell to 10% and everything else to 0', async () => {
        const admin = await makeUser('admin')

        const res = await apiRequest(app).get('/api/admin/settings/commissions').auth(admin.token)
        expect(res.status, res.text).toBe(200)
        const m = res.body.data.commissions
        // Selling defaults to 10% for the two seller-side roles.
        expect(m.seller.sell).toBe(1000)
        expect(m.tailor.sell).toBe(1000)
        // Everything else — all buy-side, client, curator — defaults to 0.
        expect(m.client.buy).toBe(0)
        expect(m.client.sell).toBe(0)
        expect(m.seller.buy).toBe(0)
        expect(m.tailor.buy).toBe(0)
        expect(m.curator.buy).toBe(0)
        expect(m.curator.sell).toBe(0)
    })

    it('updates cells via PUT, rejects unknown cells, and gates non-admins', async () => {
        const admin = await makeUser('admin')
        const member = await makeUser('client')

        const put = await apiRequest(app).put('/api/admin/settings/commissions').auth(admin.token)
            .send({ rates: { 'client:buy': 250, 'seller:sell': 800 } })
        expect(put.status, put.text).toBe(200)
        expect(put.body.data.commissions.client.buy).toBe(250)
        expect(put.body.data.commissions.seller.sell).toBe(800)

        // Persisted: a fresh GET reflects it.
        const get = await apiRequest(app).get('/api/admin/settings/commissions').auth(admin.token)
        expect(get.body.data.commissions.client.buy).toBe(250)

        // Unknown cell → 422.
        const bad = await apiRequest(app).put('/api/admin/settings/commissions').auth(admin.token)
            .send({ rates: { 'client:gift': 100 } })
        expect(bad.status).toBe(422)

        // Out-of-range → 422.
        const oor = await apiRequest(app).put('/api/admin/settings/commissions').auth(admin.token)
            .send({ rates: { 'client:buy': 99999 } })
        expect(oor.status).toBe(422)

        // Non-admin is gated.
        expect((await apiRequest(app).get('/api/admin/settings/commissions').auth(member.token)).status).toBe(403)
    })

    it('charges the buyer-side commission on checkout by the buyer account type', async () => {
        const buyer = await makeUser('client')
        const seller = await makeUser('seller')
        const a = await listing(seller.model.id, 5000)
        const address = await new Address().fill({
            userId: buyer.model.id, line1: '1 Marina', city: 'Lagos', state: 'Lagos', isDefault: true,
        }).save()

        // Default client:buy = 0 → no buyer commission.
        const free = await apiRequest(app).post('/api/checkout').auth(buyer.token)
            .send({ addressId: address.id, items: [{ listingId: a.listingId, quantity: 2 }] })
        expect([200, 201]).toContain(free.status)
        expect(free.body.data[0]).toMatchObject({ subtotal: 10000, buyerCommission: 0, total: 10000 })

        // Set client buy-side commission to 2.5% (250 bps).
        await new Setting().fill({ key: 'commission_bps:client:buy', value: '250' }).save()

        const charged = await apiRequest(app).post('/api/checkout').auth(buyer.token)
            .send({ addressId: address.id, items: [{ listingId: a.listingId, quantity: 2 }] })
        expect([200, 201]).toContain(charged.status)
        // 10000 subtotal + 2.5% = 250 commission → 10250 total.
        expect(charged.body.data[0]).toMatchObject({ subtotal: 10000, buyerCommission: 250, total: 10250 })
    })
})
