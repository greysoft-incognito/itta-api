import { CoinLedgerEntry, GamificationRole, GamificationStats, QuestCadence, TierDef, TierKey } from './types'

/**
 * Pure gamification math — tier resolution, streak, period buckets, daily-cap
 * accounting. Ported from the frontend's `utils/gamification.ts`; no data/store
 * imports so it stays trivially testable.
 */

const DAY_MS = 86_400_000

// ─── Date / period buckets ───────────────────────────────────────────────────

/** Local calendar day, 'YYYY-MM-DD'. */
export function dayKey (at: string | number | Date = Date.now()): string {
    const d = new Date(at)
    const m = `${d.getMonth() + 1}`.padStart(2, '0')
    const day = `${d.getDate()}`.padStart(2, '0')

    return `${d.getFullYear()}-${m}-${day}`
}

/** ISO-ish week bucket, 'YYYY-Www'. */
export function weekKey (at: string | number | Date = Date.now()): string {
    const d = new Date(at)
    const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    const dayNum = (target.getUTCDay() + 6) % 7 // Mon=0
    target.setUTCDate(target.getUTCDate() - dayNum + 3) // nearest Thursday
    const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4))
    const week = 1 + Math.round(
        ((target.getTime() - firstThursday.getTime()) / DAY_MS - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7,
    )

    return `${target.getUTCFullYear()}-W${`${week}`.padStart(2, '0')}`
}

/** Reset bucket for a quest cadence. Milestone/seasonal never reset within their window. */
export function periodKey (cadence: QuestCadence, at: string | number | Date = Date.now()): string {
    if (cadence === 'daily') return dayKey(at)
    if (cadence === 'weekly') return weekKey(at)

    return 'once'
}

/** Whole-day gap between two calendar days (b − a). */
export function dayGap (aDay: string, bDay: string): number {
    const a = new Date(`${aDay}T00:00:00`)
    const b = new Date(`${bDay}T00:00:00`)

    return Math.round((b.getTime() - a.getTime()) / DAY_MS)
}

// ─── Streak ──────────────────────────────────────────────────────────────────

/** Daily-coin multiplier: ×1 (days 1–2), ×1.25 (3–6), ×1.5 (7+). */
export function streakMultiplier (streakDays: number): number {
    if (streakDays >= 7) return 1.5
    if (streakDays >= 3) return 1.25

    return 1
}

// ─── Tier resolution ─────────────────────────────────────────────────────────

function gatesMet (def: TierDef, stats: GamificationStats): boolean {
    const g = def.gates
    if (!g) return true
    if (g.reliability != null && stats.reliability < g.reliability) return false
    if (g.rating != null && stats.rating < g.rating) return false
    if (g.completedOrders != null && stats.completedOrders < g.completedOrders) return false
    if (g.paidOrders != null && stats.paidOrders < g.paidOrders) return false

    return true
}

/**
 * Highest tier whose XP floor is reached AND whose gates are currently met. XP
 * is monotonic (a permanent floor); gates can fail → tier drops (decay).
 */
export function computeTier (role: GamificationRole, defs: TierDef[], profile: { xp: number, stats: GamificationStats }): TierKey {
    const ladder = defs.filter(d => d.role === role).sort((a, b) => a.order - b.order)
    let best = ladder[0]
    for (const def of ladder) {
        if (profile.xp >= def.xpFloor && gatesMet(def, profile.stats)) best = def
    }

    return best.key
}

// ─── Daily coin cap accounting ───────────────────────────────────────────────

/** Coins earned today from capped (grindable) sources. */
export function coinsEarnedToday (ledger: CoinLedgerEntry[], at: string | number | Date = Date.now()): number {
    const today = dayKey(at)

    return ledger
        .filter(e => e.capped && e.delta > 0 && dayKey(e.createdAt) === today)
        .reduce((sum, e) => sum + e.delta, 0)
}
