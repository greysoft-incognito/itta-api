import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'
import { TailorProfile } from './TailorProfile'
import { User } from './User'

export type TailorPayoutStatus = 'pending' | 'paid' | 'failed'

/**
 * TailorPayout
 *
 * A tailor's withdrawal of available earnings. Created `pending`, sent to Paystack
 * as a Transfer, and finalised `paid`/`failed` by the transfer webhook. `amount`
 * is whole naira (MoneyCast converts on the provider boundary). Mirrors
 * {@link SellerPayout}; `tailorId` is the owning user's id and `tailorProfileId`
 * the specific tailor profile it was drawn from (a curator owns many).
 */
export class TailorPayout extends Model {
    protected static table = 'tailor_payouts'

    declare id: string
    declare tailorId: string
    declare tailorProfileId?: string | null
    declare amount: number
    declare processingFee: number
    declare currency: string
    declare status: TailorPayoutStatus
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
        tailorId: 'tailor_id',
        tailorProfileId: 'tailor_profile_id',
        processingFee: 'processing_fee',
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
        processingFee: MoneyCast,
        providerData: 'json',
    }

    tailor () {
        return this.belongsTo(User, 'tailorId', 'id')
    }

    tailorProfile () {
        return this.belongsTo(TailorProfile, 'tailorProfileId', 'id')
    }
}
