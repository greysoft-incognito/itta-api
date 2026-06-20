import { CastMap, Model } from 'arkormx'

import { EntitlementPlan } from './Entitlement'
import { MoneyCast } from './Casts/MoneyCast'
import { PlanFeature } from './PlanFeature'
import { Subscription } from './Subscription'

export type PlanInterval = 'monthly' | 'quarterly' | 'yearly'
export type PlanAudience = 'client' | 'creator'
export type PlanStatus = 'active' | 'inactive'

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
    declare currency: string
    declare interval: PlanInterval
    declare paystackPlanCode?: string | null
    declare status: PlanStatus
    declare sortOrder: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        entitlementPlan: 'entitlement_plan',
        paystackPlanCode: 'paystack_plan_code',
        sortOrder: 'sort_order',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
    }

    features () {
        return this.hasMany(PlanFeature, 'planId', 'id')
    }

    subscriptions () {
        return this.hasMany(Subscription, 'planId', 'id')
    }
}
