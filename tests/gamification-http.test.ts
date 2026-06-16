import { afterEach, describe, expect, it } from 'vitest'

import { GamificationProfile } from 'src/app/models/GamificationProfile'
import { Hash } from '@arkstack/common'
import { Referral } from 'src/app/models/Referral'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { attributeReferral } from 'src/app/support/referrals'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: 'Game', lastName: role, email: `game-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { token: (await auth.create(model)).token, model }
}

describe('Gamification HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await Referral.query().where({ referrerId: id }).delete()
            await GamificationProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('seeds a role-appropriate profile and exposes config', async () => {
        const { token } = await user('client')

        const profile = await apiRequest(app).get('/api/me/gamification').auth(token)
        expect(profile.status).toBe(200)
        expect(profile.body.data).toMatchObject({ role: 'client', tierKey: 'gold', coins: 140, xp: 360 })

        const creator = await user('creator')
        const cp = await apiRequest(app).get('/api/me/gamification').auth(creator.token)
        expect(cp.body.data.tierKey).toBe('master') // xp 2300 + gates met

        const config = await apiRequest(app).get('/api/me/gamification/config').auth(token)
        expect(config.body.data.tiers.length).toBeGreaterThan(0)
        expect(config.body.data.store.some((i: { id: string }) => i.id === 'util:freeze')).toBe(true)
    })

    it('applies a daily open idempotently and advances the streak', async () => {
        const { token } = await user('client')
        await apiRequest(app).get('/api/me/gamification').auth(token) // seed (lastOpen = yesterday, streak 3)

        const first = await apiRequest(app).post('/api/me/gamification/events').auth(token)
            .send({ type: 'app-open', key: 'open-1' })
        expect(first.status).toBe(200)
        expect(first.body.data.streak.current).toBe(4)
        const afterOpen = first.body.data.coins
        expect(afterOpen).toBeGreaterThan(140) // daily-open coins granted

        // Same key → no double-grant.
        const replay = await apiRequest(app).post('/api/me/gamification/events').auth(token)
            .send({ type: 'app-open', key: 'open-1' })
        expect(replay.body.data.coins).toBe(afterOpen)
        expect(replay.body.data.streak.current).toBe(4)
    })

    it('completes and claims a quest', async () => {
        const { token } = await user('client')
        await apiRequest(app).get('/api/me/gamification').auth(token)

        const saved = await apiRequest(app).post('/api/me/gamification/events').auth(token)
            .send({ type: 'design-saved', key: `save-${randomUUID()}` })
        expect(saved.body.data.claimable).toContain('sw-d-save')
        const before = saved.body.data.coins

        const claimed = await apiRequest(app).post('/api/me/gamification/claim/sw-d-save').auth(token).send({})
        expect(claimed.status).toBe(200)
        expect(claimed.body.data.claimable).not.toContain('sw-d-save')
        expect(claimed.body.data.coins).toBe(before + 10) // sw-d-save coinReward
    })

    it('spends coins on a store item and applies its effect', async () => {
        const { token } = await user('client')
        await apiRequest(app).get('/api/me/gamification').auth(token) // coins 140, freezes 1

        const freeze = await apiRequest(app).post('/api/me/gamification/spend').auth(token)
            .send({ itemId: 'util:freeze' })
        expect(freeze.status).toBe(200)
        expect(freeze.body.data.coins).toBe(80) // 140 − 60
        expect(freeze.body.data.streak.freezes).toBe(2)

        // Too expensive → 422, unchanged.
        const broke = await apiRequest(app).post('/api/me/gamification/spend').auth(token)
            .send({ itemId: 'frame:plum' }) // 200 > 80
        expect(broke.status).toBe(422)
    })

    it('rejects client-submitted authoritative events', async () => {
        const { token } = await user('client')
        await apiRequest(app).get('/api/me/gamification').auth(token)

        const res = await apiRequest(app).post('/api/me/gamification/events').auth(token)
            .send({ type: 'order-completed', key: 'forge-1' })
        expect(res.status).toBe(422)
    })

    it('serializes concurrent spends so coins never overspend', async () => {
        const { model } = await user('client')
        const { ensureProfile, mutateProfile } = await import('src/app/support/gamification/store')
        const { spendCoins, addStreakFreeze } = await import('src/app/support/gamification/engine')
        await ensureProfile(model.id, 'client') // seed: 140 coins, 1 freeze

        // Four simultaneous 60-coin buys hitting the same row; only two fit in 140.
        const results = await Promise.allSettled(Array.from({ length: 4 }, () =>
            mutateProfile(model.id, 'client', (current) => {
                const result = spendCoins(current, 'util:freeze', 60)
                if (!result.ok) throw new Error('insufficient')

                return addStreakFreeze(result.profile, 1)
            })))

        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(2)
        expect(results.filter(r => r.status === 'rejected')).toHaveLength(2)

        const final = await GamificationProfile.query().where({ userId: model.id }).firstOrFail()
        const data = final.getAttribute('profile') as { coins: number, streak: { freezes: number } }
        expect(data.coins).toBe(20) // 140 − 2×60, never negative
        expect(data.streak.freezes).toBe(3) // seed 1 + 2 bought
    })

    it('awards the referrer server-side when a signup is attributed (authoritative)', async () => {
        const referrer = await user('client')
        const referee = await user('client')
        const code = (await referrer.model.fashionId().first())!.getAttribute('value') as string

        await attributeReferral(referee.model, code)

        const profile = (await GamificationProfile.query().where({ userId: referrer.model.id }).firstOrFail())
            .getAttribute('profile') as { coins: number, coinLedger: Array<{ reason: string }> }
        expect(profile.coins).toBe(190) // 140 client seed + 50 referral-signup
        expect(profile.coinLedger.some(e => e.reason === 'referral-signup')).toBe(true)
    })
})
