import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'
import { Subscription } from './Subscription'
import { User } from './User'

export type SubscriptionPaymentStatus = 'pending' | 'success' | 'failed'
export type SubscriptionPaymentPurpose = 'initial' | 'renewal'

/**
 * SubscriptionPayment
 *
 * One charge against a [[Subscription]] (initial purchase or renewal). The
 * provider `reference` is unique and the pending→success transition is the
 * idempotency guard, mirroring the marketplace order payment flow.
 */
export class SubscriptionPayment extends Model {
    protected static table = 'subscription_payments'

    declare id: string
    declare subscriptionId: string
    declare userId: string
    declare provider: string
    declare reference: string
    declare status: SubscriptionPaymentStatus
    declare purpose: SubscriptionPaymentPurpose
    declare amount: number
    declare currency: string
    declare authorizationUrl?: string | null
    declare providerData?: Record<string, unknown> | null
    declare periodStart?: Date | null
    declare periodEnd?: Date | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        subscriptionId: 'subscription_id',
        userId: 'user_id',
        authorizationUrl: 'authorization_url',
        providerData: 'provider_data',
        periodStart: 'period_start',
        periodEnd: 'period_end',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        providerData: 'json',
    }

    subscription () {
        return this.belongsTo(Subscription, 'subscriptionId', 'id')
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}
