import { CastMap, Model } from 'arkormx'

import { EntitlementPlan } from './Entitlement'
import { MoneyCast } from './Casts/MoneyCast'
import { PlanFeature } from './PlanFeature'
import { Subscription } from './Subscription'

export type PlanInterval = 'monthly' | 'quarterly' | 'yearly'
export type PlanAudience = 'client' | 'tailor' | 'seller'
export type PlanStatus = 'active' | 'inactive'
export type BillingCycle = 'monthly' | 'yearly'

/** Transaction kinds a provider pays commission on. */
export const COMMISSION_KINDS = ['sew_job', 'marketplace', 'fabric', 'rental'] as const
export type CommissionKind = (typeof COMMISSION_KINDS)[number]
export type CommissionRates = Partial<Record<CommissionKind, number>>

/**
 * Plan
 *
 * An admin-managed premium product. `code` is the stable key the app references;
 * `entitlementPlan` is the entitlement a paid subscription grants. `amount` is
 * whole naira (kobo only crosses the Paystack wire). `paystackPlanCode` is unused
 * by the hybrid billing flow but reserved for a future native-recurring switch.
 */
export class Plan extends Model {
  protected static table = 'plans'

  declare id: string
  declare code: string
  declare name: string
  declare description?: string | null
  declare audience: PlanAudience
  declare entitlementPlan: EntitlementPlan
  declare amount: number
  declare annualAmount?: number | null
  declare currency: string
  declare interval: PlanInterval
  declare billingEnabled: boolean
  declare isDefault: boolean
  declare rank: number
  declare commissionBps?: CommissionRates | null
  declare paystackPlanCode?: string | null
  declare status: PlanStatus
  declare sortOrder: number
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    entitlementPlan: 'entitlement_plan',
    paystackPlanCode: 'paystack_plan_code',
    sortOrder: 'sort_order',
    annualAmount: 'annual_amount',
    billingEnabled: 'billing_enabled',
    isDefault: 'is_default',
    commissionBps: 'commission_bps',
  }

  protected override casts: CastMap = {
    amount: MoneyCast,
    annualAmount: MoneyCast,
    billingEnabled: 'boolean',
    isDefault: 'boolean',
    commissionBps: 'json',
  }

  /** The price for a billing cycle, or null when the plan isn't sold that way. */
  priceFor(cycle: BillingCycle): number | null {
    if (cycle === 'yearly') return this.annualAmount ?? null

    return Number(this.amount ?? 0)
  }

  features() {
    return this.hasMany(PlanFeature, 'planId', 'id')
  }

  subscriptions() {
    return this.hasMany(Subscription, 'planId', 'id')
  }
}
