import { CastMap, Model } from 'arkormx'

import { Entitlement } from './Entitlement'
import { MoneyCast } from './Casts/MoneyCast'
import { Plan } from './Plan'
import { PlanInterval } from './Plan'
import { SubscriptionPayment } from './SubscriptionPayment'
import { User } from './User'

export type SubscriptionStatus = 'pending' | 'active' | 'past_due' | 'cancelled' | 'expired'

/**
 * Subscription
 *
 * A user's billing relationship to a [[Plan]]. Hybrid model: each period is a
 * one-time Paystack charge, but `authorizationCode` (captured from the first
 * charge) lets a future cron auto-renew. The granted [[Entitlement]] is what the
 * app gates on; this row tracks the lifecycle keeping it alive.
 */
export class Subscription extends Model {
    protected static table = 'subscriptions'

    declare id: string
    declare userId: string
    declare planId: string
    declare entitlementId?: string | null
    declare status: SubscriptionStatus
    declare amount: number
    declare currency: string
    declare interval: PlanInterval
    declare autoRenew: boolean
    declare cancelAtPeriodEnd: boolean
    declare currentPeriodStart?: Date | null
    declare currentPeriodEnd?: Date | null
    declare cancelledAt?: Date | null
    declare authorizationCode?: string | null
    declare authorizationData?: Record<string, unknown> | null
    declare customerEmail?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        planId: 'plan_id',
        entitlementId: 'entitlement_id',
        autoRenew: 'auto_renew',
        cancelAtPeriodEnd: 'cancel_at_period_end',
        currentPeriodStart: 'current_period_start',
        currentPeriodEnd: 'current_period_end',
        cancelledAt: 'cancelled_at',
        authorizationCode: 'authorization_code',
        authorizationData: 'authorization_data',
        customerEmail: 'customer_email',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        autoRenew: 'boolean',
        cancelAtPeriodEnd: 'boolean',
        authorizationData: 'json',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    plan () {
        return this.belongsTo(Plan, 'planId', 'id')
    }

    entitlement () {
        return this.belongsTo(Entitlement, 'entitlementId', 'id')
    }

    payments () {
        return this.hasMany(SubscriptionPayment, 'subscriptionId', 'id')
    }
}
