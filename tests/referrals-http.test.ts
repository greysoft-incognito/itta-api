import { afterEach, describe, expect, it } from 'vitest'
import { attributeReferral, convertReferral } from 'src/app/support/referrals'

import { Hash } from '@arkstack/common'
import { Referral } from 'src/app/models/Referral'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user () {
    const model = await new User().fill({
        firstName: 'Ref', lastName: 'User', email: `ref-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return model
}

async function codeFor (u: User): Promise<string> {
    const fashionId = await u.fashionId().first()

    return fashionId!.getAttribute('value') as string
}

describe('Referrals', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await Referral.query().where({ referrerId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('attributes a signup and converts on first paid order, with anti-fraud guards', async () => {
        const referrer = await user()
        const referee = await user()
        const code = await codeFor(referrer)

        // Self-referral is blocked.
        expect(await attributeReferral(referrer, code)).toBeNull()

        const referral = await attributeReferral(referee, code)
        expect(referral).toBeTruthy()
        expect(referral!.status).toBe('pending')
        expect(Number(referral!.coinsAwarded)).toBe(50)

        // A referee can only be attributed once.
        expect(await attributeReferral(referee, code)).toBeNull()

        // Conversion on first paid order adds the bonus.
        await convertReferral(referee.id)
        const converted = await Referral.query().findOrFail(referral!.id)
        expect(converted.status).toBe('converted')
        expect(Number(converted.coinsAwarded)).toBe(250)

        // Idempotent — a replayed conversion does nothing.
        await convertReferral(referee.id)
        const again = await Referral.query().findOrFail(referral!.id)
        expect(Number(again.coinsAwarded)).toBe(250)
    })

    it('returns null for an unknown code', async () => {
        const referee = await user()
        expect(await attributeReferral(referee, 'ITT-U-NOPE')).toBeNull()
    })

    it('exposes the referrer list, stats, and shareable code', async () => {
        const referrer = await user()
        const referee = await user()
        const code = await codeFor(referrer)
        await attributeReferral(referee, code)
        const token = (await auth.create(referrer)).token

        const list = await apiRequest(app).get('/api/me/referrals').auth(token)
        expect(list.status).toBe(200)
        expect(list.body.data).toHaveLength(1)
        expect(list.body.data[0]).toMatchObject({ refereeId: referee.id, status: 'pending', coinsAwarded: 50 })

        const stats = await apiRequest(app).get('/api/me/referrals/stats').auth(token)
        expect(stats.body.data).toMatchObject({ pending: 1, converted: 0, coinsEarned: 50 })

        const codeRes = await apiRequest(app).get('/api/me/referrals/code').auth(token)
        expect(codeRes.body.data.code).toBe(code)
    })
})
