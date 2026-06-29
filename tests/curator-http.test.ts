import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPaystack } from './setup/paystack'
import { randomUUID } from 'node:crypto'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const userIds: string[] = []
const H = 'X-Itta-Profile'

async function makeUser (role: 'client' | 'admin') {
    const model = await new User().fill({
        firstName: 'Cu', lastName: role, email: `cu-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

describe('Curator role & per-profile sessions (Phase 15B/C)', () => {
    afterEach(async () => {
        vi.restoreAllMocks()
        clearPaystack()
        for (const id of userIds) {
            await TailorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('admin provisions a curator who can then own many tailor profiles', async () => {
        const admin = await makeUser('admin')
        const u = await makeUser('client')

        // Admin grants curator → flag set + a default client profile created.
        const grant = await apiRequest(app).post(`/api/admin/users/${u.model.id}/curator`).auth(admin.token).send({})
        expect([200, 201], grant.text).toContain(grant.status)
        expect(Boolean((await User.query().find(u.model.id))?.getAttribute('isCurator'))).toBe(true)
        expect(await ClientProfile.query().where({ userId: u.model.id }).first()).toBeTruthy()

        // Curator creates TWO tailor profiles — both succeed (relaxed cardinality).
        const a = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor', bio: 'Studio A' })
        const b = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor', bio: 'Studio B' })
        expect(a.status, a.text).toBe(201)
        expect(b.status, b.text).toBe(201)
        const tailorA = a.body.data.id
        const tailorB = b.body.data.id
        expect(tailorA).not.toBe(tailorB)

        // The profiles list shows both tailors + the client, and flags the curator.
        const list = await apiRequest(app).get('/api/me/profiles').auth(u.token)
        const tailorCount = list.body.data.filter((p: { role: string }) => p.role === 'tailor').length
        expect(tailorCount).toBe(2)
        expect(list.body.isCurator).toBe(true)
    })

    it('caps a non-curator at one tailor profile', async () => {
        const u = await makeUser('client')
        const first = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor', bio: 'Solo' })
        expect(first.status, first.text).toBe(201)
        const second = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor', bio: 'Dup' })
        expect(second.status).toBe(409)
    })

    it('does not let a curator receive payouts for profiles they manage', async () => {
        const admin = await makeUser('admin')
        const u = await makeUser('client')
        await apiRequest(app).post(`/api/admin/users/${u.model.id}/curator`).auth(admin.token).send({})
        const a = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor', bio: 'A' })
        const tailorA = a.body.data.id

        // Balance is viewable (for management) while acting as the tailor profile…
        const bal = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, tailorA)
        expect(bal.status, bal.text).toBe(200)

        // …but the money-moving actions are blocked for a curator (they don't get
        // paid on behalf of the profiles they manage).
        const setAcct = await apiRequest(app).post('/api/me/tailor/payout-account').auth(u.token).set(H, tailorA)
            .send({ bankCode: '058', accountNumber: '0123456789', accountName: 'A' })
        expect(setAcct.status, setAcct.text).toBe(403)

        const reqPayout = await apiRequest(app).post('/api/me/tailor/payouts').auth(u.token).set(H, tailorA).send({ amount: 1000 })
        expect(reqPayout.status).toBe(403)
    })
})
