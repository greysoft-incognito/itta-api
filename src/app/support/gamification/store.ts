import { GamificationProfile, GamificationRole } from './types'

import { GamificationProfile as ProfileModel } from '@app/models/GamificationProfile'
import { seedProfile } from './engine'

/** Marketplace users are clients or creators; anything else (admin) plays as a client. */
export function gamificationRole (role: string | null | undefined): GamificationRole {
    return role === 'creator' ? 'creator' : 'client'
}

function rowFrom (profile: GamificationProfile) {
    return {
        userId: profile.userId,
        role: profile.role,
        coins: profile.coins,
        xp: profile.xp,
        tierKey: profile.tierKey,
        profile,
    }
}

/** Load a user's profile, seeding (and persisting) a fresh one on first access. */
export async function ensureProfile (userId: string, role: GamificationRole): Promise<{ model: ProfileModel, profile: GamificationProfile }> {
    const existing = await ProfileModel.query().where({ userId }).first()
    if (existing) return { model: existing, profile: existing.getAttribute('profile') as GamificationProfile }

    const profile = seedProfile(userId, role)
    const model = await new ProfileModel().fill(rowFrom(profile)).save()

    return { model, profile }
}

/** Persist an engine-produced profile back onto its row, syncing the headline columns. */
export async function persistProfile (model: ProfileModel, profile: GamificationProfile): Promise<GamificationProfile> {
    await model.fill(rowFrom(profile)).save()

    return profile
}
