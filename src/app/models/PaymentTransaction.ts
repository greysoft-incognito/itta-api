import { CastMap, Model } from 'arkormx'

import { MarketplaceOrder } from './MarketplaceOrder'
import { MoneyCast } from './Casts/MoneyCast'

export type PaymentStatus = 'pending' | 'success' | 'failed' | 'abandoned'

/**
 * PaymentTransaction
 *
 * A payment attempt against a [[MarketplaceOrder]] through a provider
 * (Paystack). The provider `reference` is unique; the pending→success
 * transition is the idempotency guard so a replayed webhook fulfils once.
 */
export class PaymentTransaction extends Model {
    protected static table = 'payment_transactions'

    declare id: string
    declare orderId: string
    declare provider: string
    declare reference: string
    declare status: PaymentStatus
    declare amount: number
    declare currency: string
    declare authorizationUrl?: string | null
    declare providerData?: Record<string, unknown> | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        authorizationUrl: 'authorization_url',
        providerData: 'provider_data',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        providerData: 'json',
    }

    order () {
        return this.belongsTo(MarketplaceOrder, 'orderId', 'id')
    }
}
