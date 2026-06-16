import { ensureProfile, gamificationRole, persistProfile } from './store'

import { GamificationEvent } from './types'
import { User } from '@app/models/User'
import { applyEvent } from './engine'

/**
 * Award a gamification event from an authoritative domain flow (a paid order, a
 * delivered order, a converted referral, a review). Best-effort and idempotent
 * via `event.key` — callers fire it after the domain write commits; a failure
 * here must never roll back the domain action, so wrap calls in try/catch.
 */
export async function awardGamification (userId: string, event: GamificationEvent): Promise<void> {
    const user = await User.query().find(userId)
    if (!user) return

    const { model, profile } = await ensureProfile(userId, gamificationRole(user.role))
    await persistProfile(model, applyEvent(profile, event))
}
