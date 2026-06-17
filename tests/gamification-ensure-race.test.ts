import { afterEach, describe, expect, it } from 'vitest'

import { GamificationProfile as ProfileModel } from 'src/app/models/GamificationProfile'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { app } from 'src/core/bootstrap'
import { ensureProfile } from 'src/app/support/gamification/store'
import { randomUUID } from 'node:crypto'

const ids: string[] = []

describe('gamification ensureProfile concurrency', () => {
    afterEach(async () => {
        for (const id of ids) {
            await ProfileModel.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        ids.length = 0
    })

    it('does not violate the unique constraint on concurrent first access', async () => {
        void app
        const user = await new User().fill({
            firstName: 'G', lastName: 'Probe', email: `g-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        ids.push(user.id)

        const results = await Promise.all(
            Array.from({ length: 6 }, () => ensureProfile(user.id, 'client')),
        )
        expect(results).toHaveLength(6)

        const rows = (await ProfileModel.query().where({ userId: user.id }).get()).all()
        expect(rows).toHaveLength(1)
    })
})
