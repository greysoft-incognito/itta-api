import { afterEach, describe, expect, it } from 'vitest'

import { GamificationProfile } from 'src/app/models/GamificationProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'
import { seedProfile } from 'src/app/support/gamification/engine'

const userIds: string[] = []

async function makeUser (role: 'creator' | 'admin') {
    const model = await new User().fill({
        firstName: 'Swp', lastName: role, email: `swp-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

/** Seed a creator profile carrying an expired boost and a stale (old-period) daily quest. */
async function staleProfile (userId: string) {
    const doc = seedProfile(userId, 'creator')
    doc.inventory.activeBoosts = [
        { id: 'b1', kind: 'creator-listing', targetId: 't1', startedAt: '2020-01-01T00:00:00.000Z', expiresAt: '2020-01-02T00:00:00.000Z' },
    ]
    doc.questProgress = [
        { questId: 'fx-d-respond', count: 1, completed: true, claimed: false, period: '2020-01-01', updatedAt: '2020-01-01T00:00:00.000Z' },
    ]
    doc.claimable = ['fx-d-respond']
    await new GamificationProfile().fill({
        userId, role: 'creator', coins: doc.coins, xp: doc.xp, tierKey: doc.tierKey, profile: doc,
    }).save()
}

describe('Gamification maintenance sweep HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await GamificationProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('expires boosts and resets rolled-over quests, idempotently', async () => {
        const creator = await makeUser('creator')
        const admin = await makeUser('admin')
        await staleProfile(creator.model.id)

        const res = await apiRequest(app).post('/api/admin/gamification/sweep').auth(admin.token)
        expect([200, 201]).toContain(res.status)
        expect(res.body.data.boostsExpired).toBeGreaterThanOrEqual(1)
        expect(res.body.data.questsReset).toBeGreaterThanOrEqual(1)

        // the profile reflects the maintenance
        const row = await GamificationProfile.query().where({ userId: creator.model.id }).firstOrFail()
        const profile = row.getAttribute('profile') as {
            inventory: { activeBoosts: unknown[] }
            questProgress: { questId: string, count: number, completed: boolean, period: string }[]
            claimable: string[]
        }
        expect(profile.inventory.activeBoosts).toHaveLength(0)
        const quest = profile.questProgress.find(q => q.questId === 'fx-d-respond')!
        expect(quest.count).toBe(0)
        expect(quest.completed).toBe(false)
        expect(quest.period).not.toBe('2020-01-01')
        expect(profile.claimable).not.toContain('fx-d-respond')

        // a second sweep finds nothing stale (idempotent)
        const again = await apiRequest(app).post('/api/admin/gamification/sweep').auth(admin.token)
        expect(again.body.data.boostsExpired).toBe(0)
        expect(again.body.data.questsReset).toBe(0)
    })

    it('gates the sweep to admins', async () => {
        const creator = await makeUser('creator')
        const res = await apiRequest(app).post('/api/admin/gamification/sweep').auth(creator.token)
        expect(res.status).toBe(403)
    })
})
