import { COIN_RULES, QUEST_DEFS, STORE_CATALOG, TIER_DEFS, TIER_UP_COINS, XP_RULES, storeItem, tierDefsFor } from '@app/support/gamification/config'
import { GamificationEvent, GamificationEventType, GamificationProfile, StoreItem } from '@app/support/gamification/types'
import { activateBoost, addStreakFreeze, applyEvent, claimReward, dismissMoment, enqueueMoment, grantCosmetic, spendCoins } from '@app/support/gamification/engine'
import { ensureProfile, gamificationRole, persistProfile } from '@app/support/gamification/store'

import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'

/**
 * Value/reputation events that move money- or trust-backed state. These are
 * emitted server-side from the owning domain flows, never accepted from the
 * client — so coins/XP/stats can't be forged.
 */
const AUTHORITATIVE_EVENTS = new Set<GamificationEventType>([
    'order-placed', 'order-completed', 'five-star-received', 'referral-signup', 'referral-converted',
    'review-left', 'creator-followed',
])

/**
 * GamificationController
 *
 * The user's gamification surface: read the profile and config, ingest safe
 * engagement events, claim quest rewards, spend coins in the store, and dismiss
 * moment prompts. The engine ([[engine]]) owns the rules; this controller just
 * loads → applies → persists, returning the new profile each time.
 */
export default class GamificationController extends BaseController {
    /** GET /me/gamification — the user's profile (seeded on first access). */
    async show () {
        const { profile } = await this.load()

        return this.ok(profile)
    }

    /** GET /me/gamification/config — tiers, quests, economy rules, and the store catalog. */
    async config () {
        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: { tiers: TIER_DEFS, quests: QUEST_DEFS, coinRules: COIN_RULES, xpRules: XP_RULES, tierUpCoins: TIER_UP_COINS, store: STORE_CATALOG },
        }
    }

    /** POST /me/gamification/events — ingest a safe engagement event (idempotent on `key`). */
    async track () {
        const data = await this.validate({
            type: ['required', 'string'],
            key: ['nullable', 'string'],
            meta: ['nullable', 'object'],
        })

        const type = data.type as GamificationEventType
        if (AUTHORITATIVE_EVENTS.has(type)) {
            throw new RequestException('That event is awarded by the server, not the client', 422)
        }

        const { model, profile } = await this.load()
        const event: GamificationEvent = { type, key: (data.key as string) ?? undefined, meta: this.safeMeta(data.meta) }
        const next = this.withDerivedMoments(profile, applyEvent(profile, event))
        await persistProfile(model, next)

        return this.ok(next)
    }

    /** POST /me/gamification/claim/:quest — claim a completed quest's reward. */
    async claim () {
        const { model, profile } = await this.load()
        const next = claimReward(profile, String(this.params.quest))
        await persistProfile(model, next)

        return this.ok(next)
    }

    /** POST /me/gamification/spend — buy a store item, applying its inventory effect. */
    async spend () {
        const data = await this.validate({ itemId: ['required', 'string'], targetId: ['nullable', 'string'] })
        const item = storeItem(String(data.itemId))
        if (!item || item.available === false) throw new RequestException('That item is unavailable', 422)

        const { model, profile } = await this.load()
        const result = spendCoins(profile, item.id, item.price)
        if (!result.ok) throw new RequestException('You do not have enough coins', 422)

        const next = this.applyPurchaseEffect(result.profile, item, data.targetId as string | undefined)
        await persistProfile(model, next)

        return this.ok(next)
    }

    /** POST /me/gamification/moments/:moment/dismiss — suppress a prompt. */
    async dismiss () {
        const { model, profile } = await this.load()
        const next = dismissMoment(profile, String(this.params.moment))
        await persistProfile(model, next)

        return this.ok(next)
    }

    /** Mirror the store catalog's effect onto inventory after a successful spend. */
    private applyPurchaseEffect (profile: GamificationProfile, item: StoreItem, targetId?: string): GamificationProfile {
        if (item.category === 'cosmetic') return grantCosmetic(profile, item.id, true)
        if (item.id === 'util:freeze') return addStreakFreeze(profile, 1)
        if (item.category === 'boost') {
            const kind = item.id === 'boost:listing' ? 'creator-listing' : 'sew-post'

            return activateBoost(profile, kind, targetId ?? 'pending', 24)
        }

        return profile
    }

    /** Enqueue tier-up and reward-ready prompts when an event crosses those thresholds. */
    private withDerivedMoments (before: GamificationProfile, after: GamificationProfile): GamificationProfile {
        let p = after
        const ladder = tierDefsFor(after.role)
        const beforeOrder = ladder.find(d => d.key === before.tierKey)?.order ?? 0
        const afterOrder = ladder.find(d => d.key === after.tierKey)?.order ?? 0
        if (afterOrder > beforeOrder) {
            const label = ladder.find(d => d.key === after.tierKey)?.label ?? after.tierKey
            p = enqueueMoment(p, {
                kind: 'tier-up', priority: 100, id: `tier-up:${after.tierKey}`,
                title: `You reached ${label}`, meta: { tierKey: after.tierKey },
            })
        }
        if (after.claimable.length > before.claimable.length) {
            p = enqueueMoment(p, {
                kind: 'reward-ready', priority: 30, id: `reward-ready:${after.claimable.length}`,
                title: 'Rewards ready to claim', meta: { count: after.claimable.length },
            })
        }

        return p
    }

    private safeMeta (meta: unknown): Record<string, string | number | boolean> | undefined {
        if (!meta || typeof meta !== 'object') return undefined
        const out: Record<string, string | number | boolean> = {}
        for (const [k, v] of Object.entries(meta as Record<string, unknown>)) {
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v
        }

        return out
    }

    private load () {
        const user = this.ctx.req.user!

        return ensureProfile(user.id, gamificationRole(user.role))
    }

    private ok (profile: GamificationProfile) {
        return this.ctx.res.status(200).json({ status: 'success', message: 'OK', data: profile })
    }
}
