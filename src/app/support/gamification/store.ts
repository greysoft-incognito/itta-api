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

// Per-user serialization. A profile is one row mutated by read-modify-write; an
// in-process async lock keyed by user makes that sequence atomic so concurrent
// requests can't lose updates (no overspend, no dropped coins). This guards a
// single node — horizontal scaling would additionally need a distributed lock
// or DB row lock (ArkORMX exposes neither today).
const userLocks = new Map<string, Promise<unknown>>()

async function withUserLock<T> (userId: string, fn: () => Promise<T>): Promise<T> {
    const previous = userLocks.get(userId) ?? Promise.resolve()
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
        release = resolve
    })
    const chained = previous.then(() => gate)
    userLocks.set(userId, chained)

    await previous.catch(() => undefined)
    try {
        return await fn()
    } finally {
        release()
        if (userLocks.get(userId) === chained) userLocks.delete(userId)
    }
}

/**
 * Read-modify-write a user's profile, serialized per user so concurrent
 * mutations to its single row can't lose updates. The mutator may throw a
 * business error (e.g. insufficient coins); it propagates to the caller and no
 * write happens.
 */
export async function mutateProfile (
    userId: string,
    role: GamificationRole,
    mutate: (current: GamificationProfile) => GamificationProfile,
): Promise<GamificationProfile> {
    return withUserLock(userId, async () => {
        const existing = await ProfileModel.query().where({ userId }).first()
        const model = existing ?? await new ProfileModel().fill(rowFrom(seedProfile(userId, role))).save()
        const next = mutate(model.getAttribute('profile') as GamificationProfile)
        await model.fill(rowFrom(next)).save()

        return next
    })
}
