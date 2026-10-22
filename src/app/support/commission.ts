import type { CommissionKind, PlanAudience } from '@app/models/Plan'

import { defaultCommissionBps } from './settings'
import { effectivePlan } from './features'

/**
 * The commission (bps) a provider pays on one kind of transaction: their
 * effective plan's rate for that kind, else the global default for the kind.
 * Charged only on completed value, deducted from the provider's earnings.
 */
export async function providerCommissionBps(
  userId: string,
  audience: PlanAudience,
  kind: CommissionKind,
): Promise<number> {
  const plan = await effectivePlan(userId, audience)
  const rate = plan?.commissionBps?.[kind]

  if (rate != null && Number.isFinite(Number(rate))) return Number(rate)

  return defaultCommissionBps(kind)
}

/** The commission kind for a marketplace order line (fabric vs everything else). */
export function commissionKindForListable(
  listableType: string | null | undefined,
): 'fabric' | 'marketplace' {
  return String(listableType ?? '').toLowerCase() === 'fabric' ? 'fabric' : 'marketplace'
}

/** `amount` net of a commission in basis points, rounded to whole naira. */
export function netOf(amount: number, bps: number): number {
  return Math.round((amount * (10_000 - bps)) / 10_000)
}
