import { Resource } from 'resora'

/**
 * TailorPayoutResource — mirrors the frontend `TailorWithdrawal` contract.
 */
export default class TailorPayoutResource extends Resource {
    data () {
        return {
            id: this.id,
            tailorId: this.tailorId,
            amount: Number(this.amount ?? 0),
            processingFee: Number(this.processingFee ?? 0),
            bankSummary: this.bankSummary ?? null,
            status: this.status,
            requestedAt: this.createdAt,
            paidAt: this.paidAt ?? null,
            failureReason: this.failureReason ?? null,
        }
    }
}
