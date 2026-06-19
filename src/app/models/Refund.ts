import { CastMap, Model } from 'arkormx'

import { MarketplaceOrder } from './MarketplaceOrder'
import { MoneyCast } from './Casts/MoneyCast'
import { PaymentTransaction } from './PaymentTransaction'

export type RefundStatus = 'pending' | 'processed' | 'failed'

/**
 * Refund
 *
 * A refund against a settled marketplace payment. Initiated by an admin, sent to
 * Paystack, and finalised by the refund webhook. `amount` is whole naira (the
 * MoneyCast handles the subunit conversion on the provider boundary).
 */
export class Refund extends Model {
    protected static table = 'refunds'

    declare id: string
    declare orderId: string
    declare paymentTransactionId: string
    declare initiatedById?: string | null
    declare amount: number
    declare currency: string
    declare reason?: string | null
    declare status: RefundStatus
    declare providerReference?: string | null
    declare providerData?: Record<string, unknown> | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        paymentTransactionId: 'payment_transaction_id',
        initiatedById: 'initiated_by_id',
        providerReference: 'provider_reference',
        providerData: 'provider_data',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        providerData: 'json',
    }

    order () {
        return this.belongsTo(MarketplaceOrder, 'orderId', 'id')
    }

    transaction () {
        return this.belongsTo(PaymentTransaction, 'paymentTransactionId', 'id')
    }
}
