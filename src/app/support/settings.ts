import { Setting } from '@app/models/Setting'

export const PLATFORM_FEE_KEY = 'platform_fee_bps'

/** Read a raw setting value, or null when unset. */
export async function getSetting (key: string): Promise<string | null> {
    const row = await Setting.query().where({ key }).first()

    return row ? String(row.getAttribute('value')) : null
}

/** Upsert a setting value. */
export async function setSetting (key: string, value: string): Promise<void> {
    const row = await Setting.query().where({ key }).first()
    if (row) await row.fill({ value }).save()
    else await new Setting().fill({ key, value }).save()
}

// ─── Commission matrix ───────────────────────────────────────────────────────
//
// Every account type collects (or doesn't) a commission on each side of a
// transaction. Rates are basis points (1% = 100 bps), admin-tunable per cell via
// the `commission_bps:{role}:{side}` setting. Defaults are 0 — collect nothing —
// except the marketplace/bespoke selling fee, which keeps the existing 10%.
// `commissionBps` resolves: explicit setting → (seller-sell only) legacy
// `platform_fee_bps` → built-in default.

export type CommissionSide = 'buy' | 'sell'
export const COMMISSION_ROLES = ['client', 'tailor', 'seller', 'curator'] as const
export const COMMISSION_SIDES: readonly CommissionSide[] = ['buy', 'sell']
export type CommissionRole = typeof COMMISSION_ROLES[number]

/** Built-in defaults; any cell not listed is 0 (no commission). */
const COMMISSION_DEFAULTS: Record<string, number> = {
    'seller:sell': 1000,
    'tailor:sell': 1000,
}

export function commissionKey (role: string, side: CommissionSide): string {
    return `commission_bps:${role}:${side}`
}

function clampBps (bps: number): number {
    return Math.max(0, Math.min(10_000, Math.round(bps)))
}

/**
 * The commission rate (bps) for a role on one side of a transaction. Falls back
 * to the legacy global platform fee for seller selling so any previously-set
 * marketplace fee carries over, then to the built-in default.
 */
export async function commissionBps (role: string, side: CommissionSide): Promise<number> {
    const stored = await getSetting(commissionKey(role, side))
    if (stored != null && stored !== '') return Number(stored)

    if (role === 'seller' && side === 'sell') {
        const legacy = await getSetting(PLATFORM_FEE_KEY)
        if (legacy != null && legacy !== '') return Number(legacy)
        if (process.env.PLATFORM_FEE_BPS) return Number(process.env.PLATFORM_FEE_BPS)
    }

    return COMMISSION_DEFAULTS[`${role}:${side}`] ?? 0
}

/** Persist a single commission cell (clamped to 0–10000 bps). */
export async function setCommissionBps (role: string, side: CommissionSide, bps: number): Promise<number> {
    const clamped = clampBps(bps)
    await setSetting(commissionKey(role, side), String(clamped))

    return clamped
}

/** The full role × side commission matrix (resolved, including defaults). */
export async function allCommissions (): Promise<Record<string, Record<CommissionSide, number>>> {
    const matrix: Record<string, Record<CommissionSide, number>> = {}
    for (const role of COMMISSION_ROLES) {
        matrix[role] = { buy: 0, sell: 0 }
        for (const side of COMMISSION_SIDES) {
            matrix[role][side] = await commissionBps(role, side)
        }
    }

    return matrix
}

// ─── Payout policy ───────────────────────────────────────────────────────────
//
// Withdrawal rules shown to sellers/tailors and enforced server-side, so the UI
// never displays an unbacked number. Admin-tunable; defaults reflect current
// behaviour (no processing fee).

export interface PayoutPolicy {
    /** Processing fee in basis points, applied to amounts above `feeThreshold`. */
    feeBps: number
    /** Amounts at or below this incur no processing fee (whole naira). */
    feeThreshold: number
    /** Business days for a transfer to settle (display only). */
    clearingDays: number
    /** Minimum withdrawal amount (whole naira). */
    minAmount: number
}

const PAYOUT_POLICY_DEFAULTS: PayoutPolicy = {
    feeBps: 0,
    feeThreshold: 50_000,
    clearingDays: 2,
    minAmount: 1_000,
}

const PAYOUT_POLICY_KEYS: Record<keyof PayoutPolicy, string> = {
    feeBps: 'payout_fee_bps',
    feeThreshold: 'payout_fee_threshold',
    clearingDays: 'payout_clearing_days',
    minAmount: 'payout_min_amount',
}

/** The current withdrawal policy (resolved settings over defaults). */
export async function payoutPolicy (): Promise<PayoutPolicy> {
    const policy = { ...PAYOUT_POLICY_DEFAULTS }
    for (const key of Object.keys(PAYOUT_POLICY_KEYS) as Array<keyof PayoutPolicy>) {
        const stored = await getSetting(PAYOUT_POLICY_KEYS[key])
        if (stored != null && stored !== '') policy[key] = Number(stored)
    }

    return policy
}

/** Persist one or more payout-policy fields (each clamped to a sane range). */
export async function setPayoutPolicy (patch: Partial<PayoutPolicy>): Promise<PayoutPolicy> {
    if (patch.feeBps != null) await setSetting(PAYOUT_POLICY_KEYS.feeBps, String(clampBps(patch.feeBps)))
    if (patch.feeThreshold != null) await setSetting(PAYOUT_POLICY_KEYS.feeThreshold, String(Math.max(0, Math.round(patch.feeThreshold))))
    if (patch.clearingDays != null) await setSetting(PAYOUT_POLICY_KEYS.clearingDays, String(Math.max(0, Math.round(patch.clearingDays))))
    if (patch.minAmount != null) await setSetting(PAYOUT_POLICY_KEYS.minAmount, String(Math.max(0, Math.round(patch.minAmount))))

    return payoutPolicy()
}

/** The processing fee (whole naira) for a withdrawal of `amount` under `policy`. */
export function payoutProcessingFee (amount: number, policy: PayoutPolicy): number {
    if (amount <= policy.feeThreshold || policy.feeBps <= 0) return 0

    return Math.round(amount * policy.feeBps / 10_000)
}

// ─── Legacy marketplace platform fee ─────────────────────────────────────────
// Thin aliases for the seller selling commission so the existing admin
// platform-fee endpoint and callers keep working.

/** Marketplace platform fee (bps) — alias for the seller selling commission. */
export async function platformFeeBps (): Promise<number> {
    return commissionBps('seller', 'sell')
}

/** Persist the marketplace platform fee — alias for the seller selling commission. */
export async function setPlatformFeeBps (bps: number): Promise<number> {
    return setCommissionBps('seller', 'sell', bps)
}
