import { gamificationRole, mutateProfile } from './store'

import { GamificationEvent } from './types'
import { User } from '@app/models/User'
import { applyEvent } from './engine'

/**
 * Award a gamification event from an authoritative domain flow (a paid order, a
 * delivered order, a converted referral, a review). Best-effort, serialized via
 * {@link mutateProfile}, and idempotent on `event.key` — callers fire it after
 * the domain write commits; a failure here must never roll back the domain
 * action, so wrap calls in try/catch.
 */
export async function awardGamification (userId: string, event: GamificationEvent): Promise<void> {
    const user = await User.query().find(userId)
    if (!user) return

    await mutateProfile(userId, gamificationRole(user.role), current => applyEvent(current, event))
}
