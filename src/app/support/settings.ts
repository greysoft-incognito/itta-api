import { COMMISSION_KINDS, CommissionKind } from '@app/models/Plan'
import { Setting } from '@app/models/Setting'

/** Read a raw setting value, or null when unset. */
export async function getSetting(key: string): Promise<string | null> {
  const row = await Setting.query().where({ key }).first()

  return row ? String(row.getAttribute('value')) : null
}

/** Upsert a setting value. */
export async function setSetting(key: string, value: string): Promise<void> {
  const row = await Setting.query().where({ key }).first()

  if (row) await row.fill({ value }).save()
  else await new Setting().fill({ key, value }).save()
}

// ─── Commissions ─────────────────────────────────────────────────────────────
//
// Providers (tailors, sellers) pay commission on completed transactions, by
// transaction kind. The rate comes from the provider's plan (`Plan.commissionBps`,
// see support/commission.ts); a kind the plan leaves unset uses the global
// default below, admin-tunable via `commission_bps:kind:{kind}`.
//
// Buyers pay nothing on top by default. The buyer fee per account type
// (`commission_bps:{role}:buy`) stays available for admins who want one.
// Rates are basis points (1% = 100 bps).

export const COMMISSION_ROLES = ['client', 'tailor', 'seller', 'curator'] as const
export type CommissionRole = (typeof COMMISSION_ROLES)[number]

/** Built-in provider defaults per kind (2026 pricing structure). */
export const COMMISSION_KIND_DEFAULTS: Record<CommissionKind, number> = {
  sew_job: 1500,
  marketplace: 1200,
  fabric: 1000,
  rental: 1200,
}

function clampBps(bps: number): number {
  return Math.max(0, Math.min(10_000, Math.round(bps)))
}

const kindKey = (kind: CommissionKind) => `commission_bps:kind:${kind}`
const buyerKey = (role: string) => `commission_bps:${role}:buy`

/** The global default commission for a transaction kind. */
export async function defaultCommissionBps(kind: CommissionKind): Promise<number> {
  const stored = await getSetting(kindKey(kind))

  if (stored != null && stored !== '') return Number(stored)

  return COMMISSION_KIND_DEFAULTS[kind]
}

/** Every kind's global default commission. */
export async function allDefaultCommissions(): Promise<Record<CommissionKind, number>> {
  const out = {} as Record<CommissionKind, number>

  for (const kind of COMMISSION_KINDS) out[kind] = await defaultCommissionBps(kind)

  return out
}

/** Persist a kind's global default commission (clamped to 0–10000 bps). */
export async function setDefaultCommissionBps(kind: CommissionKind, bps: number): Promise<number> {
  const clamped = clampBps(bps)

  await setSetting(kindKey(kind), String(clamped))

  return clamped
}

/** The fee a buyer of this account type pays on top at checkout (default 0). */
export async function buyerFeeBps(role: string): Promise<number> {
  const stored = await getSetting(buyerKey(role))

  return stored != null && stored !== '' ? Number(stored) : 0
}

/** Every account type's buyer fee. */
export async function allBuyerFees(): Promise<Record<CommissionRole, number>> {
  const out = {} as Record<CommissionRole, number>

  for (const role of COMMISSION_ROLES) out[role] = await buyerFeeBps(role)

  return out
}

/** Persist one account type's buyer fee (clamped to 0–10000 bps). */
export async function setBuyerFeeBps(role: string, bps: number): Promise<number> {
  const clamped = clampBps(bps)

  await setSetting(buyerKey(role), String(clamped))

  return clamped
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
export async function payoutPolicy(): Promise<PayoutPolicy> {
  const policy = { ...PAYOUT_POLICY_DEFAULTS }

  for (const key of Object.keys(PAYOUT_POLICY_KEYS) as Array<keyof PayoutPolicy>) {
    const stored = await getSetting(PAYOUT_POLICY_KEYS[key])

    if (stored != null && stored !== '') policy[key] = Number(stored)
  }

  return policy
}

/** Persist one or more payout-policy fields (each clamped to a sane range). */
export async function setPayoutPolicy(patch: Partial<PayoutPolicy>): Promise<PayoutPolicy> {
  if (patch.feeBps != null)
    await setSetting(PAYOUT_POLICY_KEYS.feeBps, String(clampBps(patch.feeBps)))

  if (patch.feeThreshold != null)
    await setSetting(
      PAYOUT_POLICY_KEYS.feeThreshold,
      String(Math.max(0, Math.round(patch.feeThreshold))),
    )

  if (patch.clearingDays != null)
    await setSetting(
      PAYOUT_POLICY_KEYS.clearingDays,
      String(Math.max(0, Math.round(patch.clearingDays))),
    )

  if (patch.minAmount != null)
    await setSetting(PAYOUT_POLICY_KEYS.minAmount, String(Math.max(0, Math.round(patch.minAmount))))

  return payoutPolicy()
}

/** The processing fee (whole naira) for a withdrawal of `amount` under `policy`. */
export function payoutProcessingFee(amount: number, policy: PayoutPolicy): number {
  if (amount <= policy.feeThreshold || policy.feeBps <= 0) return 0

  return Math.round((amount * policy.feeBps) / 10_000)
}

// ─── Legacy marketplace platform fee ─────────────────────────────────────────
// Aliases for the marketplace default commission, so the existing admin
// platform-fee endpoint keeps working.

/** The marketplace default commission (bps). */
export async function platformFeeBps(): Promise<number> {
  return defaultCommissionBps('marketplace')
}

/** Persist the marketplace default commission. */
export async function setPlatformFeeBps(bps: number): Promise<number> {
  return setDefaultCommissionBps('marketplace', bps)
}
