import { gamificationRole, mutateProfile } from './store'

import { GamificationProfile as ProfileModel } from '@app/models/GamificationProfile'
import { maintainProfile } from './engine'

export interface GamificationSweepSummary {
    scanned: number
    boostsExpired: number
    questsReset: number
    tiersChanged: number
}

/**
 * Scheduled gamification maintenance across every profile: expire boosts past
 * their window, reset daily/weekly quests whose period rolled over, and recompute
 * tiers. Idempotent (a second run finds nothing stale) and meant to be POSTed on
 * a schedule like the order/account/media sweeps. Each profile is mutated through
 * the per-user lock so it can't race a live request.
 */
export async function sweepGamification (now: number = Date.now()): Promise<GamificationSweepSummary> {
    const at = new Date(now).toISOString()
    const rows = (await ProfileModel.query().get()).all()

    let boostsExpired = 0
    let questsReset = 0
    let tiersChanged = 0

    for (const row of rows) {
        const userId = String(row.getAttribute('userId'))
        const role = gamificationRole(row.getAttribute('role') as string)
        await mutateProfile(userId, role, (profile) => {
            const result = maintainProfile(profile, at)
            boostsExpired += result.boostsExpired
            questsReset += result.questsReset
            if (result.tierChanged) tiersChanged += 1

            return result.profile
        })
    }

    return { scanned: rows.length, boostsExpired, questsReset, tiersChanged }
}
