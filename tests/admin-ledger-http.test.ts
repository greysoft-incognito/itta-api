import { afterEach, describe, expect, it } from 'vitest'

import { CoinAdjustment } from 'src/app/models/CoinAdjustment'
import { GamificationProfile } from 'src/app/models/GamificationProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'admin') {
    const model = await new User().fill({
        firstName: 'Led', lastName: role, email: `led-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function coins (userId: string): Promise<number> {
    const row = await GamificationProfile.query().where({ userId }).first()

    return Number(row?.getAttribute('coins') ?? 0)
}

describe('Admin gamification ledger HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await CoinAdjustment.query().where({ userId: id }).delete()
            await GamificationProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('credits and debits a user, clamps at zero, and writes the audit trail', async () => {
        const member = await makeUser('client')
        const admin = await makeUser('admin')

        // credit 100 coins
        const credit = await apiRequest(app).post(`/api/admin/gamification/${member.model.id}/coins`).auth(admin.token)
            .send({ delta: 100, reason: 'Goodwill for a support issue' })
        expect(credit.status, credit.text).toBe(201)
        expect(credit.body.data).toMatchObject({ delta: 100, applied: 100 })
        const afterCredit = await coins(member.model.id)
        expect(afterCredit).toBe(credit.body.data.balanceAfter)
        expect(afterCredit).toBeGreaterThanOrEqual(100)

        // debit more than the balance → clamps to remove only what's there
        const debit = await apiRequest(app).post(`/api/admin/gamification/${member.model.id}/coins`).auth(admin.token)
            .send({ delta: -999999, reason: 'Reversal' })
        expect(debit.status, debit.text).toBe(201)
        expect(debit.body.data.applied).toBe(-afterCredit) // only removed the balance
        expect(debit.body.data.balanceAfter).toBe(0)
        expect(await coins(member.model.id)).toBe(0)

        // a zero adjustment is rejected
        const zero = await apiRequest(app).post(`/api/admin/gamification/${member.model.id}/coins`).auth(admin.token)
            .send({ delta: 0, reason: 'noop' })
        expect(zero.status).toBe(422)

        // the audit trail has both real adjustments, newest first
        const audit = await apiRequest(app).get(`/api/admin/gamification/adjustments?userId=${member.model.id}`).auth(admin.token)
        expect(audit.status, audit.text).toBe(200)
        expect(audit.body.data).toHaveLength(2)
        expect(audit.body.data[0]).toMatchObject({ adminId: admin.model.id, applied: -afterCredit })
    })

    it('404s an unknown user and gates the admin routes', async () => {
        const member = await makeUser('client')
        const admin = await makeUser('admin')

        // unknown user
        const missing = await apiRequest(app).post(`/api/admin/gamification/${randomUUID()}/coins`).auth(admin.token)
            .send({ delta: 50, reason: 'x' })
        expect(missing.status).toBe(404)

        // a non-admin cannot adjust or read the audit trail
        expect((await apiRequest(app).post(`/api/admin/gamification/${member.model.id}/coins`).auth(member.token).send({ delta: 50, reason: 'x' })).status).toBe(403)
        expect((await apiRequest(app).get('/api/admin/gamification/adjustments').auth(member.token)).status).toBe(403)
    })
})
