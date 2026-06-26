import { CastMap, Model } from 'arkormx'

import { DisputeMessage } from './DisputeMessage'
import { MoneyCast } from './Casts/MoneyCast'

export type DisputeCategory =
    | 'late-delivery' | 'wrong-size-or-fit' | 'quality-issue'
    | 'damaged-or-defective' | 'no-show' | 'refund-request' | 'other'

export type DisputeStatus =
    | 'open' | 'under-review' | 'awaiting-info'
    | 'resolved-refund' | 'resolved-no-action' | 'closed'

/**
 * Dispute
 *
 * A dispute thread on an order. Opened by a participant; resolved by an admin.
 */
export class Dispute extends Model {
    protected static table = 'disputes'

    declare id: string
    declare orderId: string
    declare openedBy: 'client' | 'provider'
    declare openedById: string
    declare category: DisputeCategory
    declare status: DisputeStatus
    declare resolution?: string | null
    declare refundAmount?: number | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        openedBy: 'opened_by',
        openedById: 'opened_by_id',
        refundAmount: 'refund_amount',
    }

    protected override casts: CastMap = {
        refundAmount: MoneyCast,
    }

    messages () {
        return this.hasMany(DisputeMessage, 'disputeId', 'id')
    }
}
