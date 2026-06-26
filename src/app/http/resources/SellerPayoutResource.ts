import { Resource } from 'resora'

/**
 * SellerPayoutResource — mirrors the frontend `SellerWithdrawal` contract.
 */
export default class SellerPayoutResource extends Resource {
    data () {
        return {
            id: this.id,
            sellerId: this.sellerId,
            amount: Number(this.amount ?? 0),
            bankSummary: this.bankSummary ?? null,
            status: this.status,
            requestedAt: this.createdAt,
            paidAt: this.paidAt ?? null,
            failureReason: this.failureReason ?? null,
        }
    }
}
