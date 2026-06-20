import { GamificationProfile, GamificationRole } from './types'

import { DB } from 'arkormx'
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

/**
 * Find the user's profile row, seeding one on first access. `firstOrCreate` is
 * find-then-insert (not an atomic upsert), so two concurrent first-accesses can
 * both miss the find and one insert then hits the `user_id` unique constraint.
 * Catch that race and re-read the row the winner created.
 */
async function loadOrCreateModel (userId: string, role: GamificationRole): Promise<ProfileModel> {
    const existing = await ProfileModel.query().where({ userId }).first()
    if (existing) return existing

    try {
        return await ProfileModel.query().create(rowFrom(seedProfile(userId, role)))
    } catch (error) {
        const row = await ProfileModel.query().where({ userId }).first()
        if (row) return row
        throw error
    }
}

/** Load a user's profile, seeding (and persisting) a fresh one on first access. */
export async function ensureProfile (userId: string, role: GamificationRole): Promise<{ model: ProfileModel, profile: GamificationProfile }> {
    const model = await loadOrCreateModel(userId, role)

    return { model, profile: model.getAttribute('profile') as GamificationProfile }
}

/** Persist an engine-produced profile back onto its row, syncing the headline columns. */
export async function persistProfile (model: ProfileModel, profile: GamificationProfile): Promise<GamificationProfile> {
    await model.fill(rowFrom(profile)).save()

    return profile
}

// ─── Per-user serialization of read-modify-write ──────────────────────────────
//
// A profile is one row mutated read-modify-write, so concurrent mutations must
// not lose updates (no overspend, no dropped coins). Two layers:
//
//  1. In-process async lock keyed by user — serializes same-node requests in
//     memory, WITHOUT holding a DB connection while a caller waits (avoids pool
//     exhaustion under same-user contention).
//  2. Postgres transaction-scoped advisory lock keyed by user — serializes across
//     processes/nodes for a scaled-out deployment, auto-released on commit/rollback.
//
// Layer 1 makes layer 2 cheap (at most one in-flight transaction per user per
// node), and layer 2 covers what an in-process lock can't.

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
 * Read-modify-write a user's profile, serialized per user (see above). The
 * mutator may throw a business error (e.g. insufficient coins); it rolls the
 * transaction back and propagates, so no write happens.
 */
export async function mutateProfile (
    userId: string,
    role: GamificationRole,
    mutate: (current: GamificationProfile) => GamificationProfile,
): Promise<GamificationProfile> {
    return withUserLock(userId, () => DB.transaction(async (db) => {
        await db.raw('SELECT pg_advisory_xact_lock(hashtext(?))', [userId])

        const model = await loadOrCreateModel(userId, role)
        const next = mutate(model.getAttribute('profile') as GamificationProfile)
        await model.fill(rowFrom(next)).save()

        return next
    }))
}
