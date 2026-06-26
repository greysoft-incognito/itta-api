import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'
import { User } from './User'

export type SellerPayoutStatus = 'pending' | 'paid' | 'failed'

/**
 * SellerPayout
 *
 * A seller's withdrawal of available balance. Created `pending`, sent to Paystack
 * as a Transfer, and finalised `paid`/`failed` by the transfer webhook. `amount`
 * is whole naira (MoneyCast converts on the provider boundary).
 */
export class SellerPayout extends Model {
    protected static table = 'seller_payouts'

    declare id: string
    declare sellerId: string
    declare amount: number
    declare currency: string
    declare status: SellerPayoutStatus
    declare bankSummary?: string | null
    declare providerRecipientCode?: string | null
    declare providerTransferCode?: string | null
    declare providerReference?: string | null
    declare failureReason?: string | null
    declare providerData?: Record<string, unknown> | null
    declare paidAt?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        sellerId: 'seller_id',
        bankSummary: 'bank_summary',
        providerRecipientCode: 'provider_recipient_code',
        providerTransferCode: 'provider_transfer_code',
        providerReference: 'provider_reference',
        failureReason: 'failure_reason',
        providerData: 'provider_data',
        paidAt: 'paid_at',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        providerData: 'json',
    }

    seller () {
        return this.belongsTo(User, 'sellerId', 'id')
    }
}
