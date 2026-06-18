import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { HasFashionId } from '@app/traits/HasFashionId'
import { Measurement } from './Measurement'
import { MoneyCast } from './Casts/MoneyCast'
import { User } from './User'

export type DirectSewRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'

export interface DesignReference {
    kind: 'catalog' | 'fashion-id' | 'upload' | 'description'
    designId?: string
    fashionId?: string
    photos?: string[]
    description?: string
}

/**
 * DirectSewRequest
 *
 * A client's private commission to a specific creator — distinct from a public
 * sew post that takes bids. Carries a typed design reference, the budget spec,
 * fabric handling, and an immutable snapshot of the client's measurements at
 * request time. Status follows pending → accepted/declined (creator) or
 * cancelled (client); `creatorRepliedAt` lets the creator inbox show "replied"
 * without leaving the pending state.
 */
export class DirectSewRequest extends use(HasFashionId, Model) {
    protected static table = 'direct_sew_requests'

    declare id: string
    declare clientId: string
    declare creatorId: string
    declare designReference: DesignReference
    declare measurementProfileId?: string | null
    declare snapshotLabel?: string | null
    declare snapshotValues?: Record<string, number> | null
    declare snapshotCompleteness: number
    declare fabricHandling: string
    declare budgetKind: string
    declare budgetAmount?: number | null
    declare desiredDeliveryDate?: Date | string | null
    declare notes?: string | null
    declare status: DirectSewRequestStatus
    declare creatorRepliedAt?: Date | null
    declare creatorReplyMessage?: string | null
    declare orderId?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        clientId: 'client_id',
        creatorId: 'creator_id',
        designReference: 'design_reference',
        measurementProfileId: 'measurement_profile_id',
        snapshotLabel: 'snapshot_label',
        snapshotValues: 'snapshot_values',
        snapshotCompleteness: 'snapshot_completeness',
        fabricHandling: 'fabric_handling',
        budgetKind: 'budget_kind',
        budgetAmount: 'budget_amount',
        desiredDeliveryDate: 'desired_delivery_date',
        creatorRepliedAt: 'creator_replied_at',
        creatorReplyMessage: 'creator_reply_message',
        orderId: 'order_id',
    }

    protected override casts: CastMap = {
        designReference: 'json',
        snapshotValues: 'json',
        budgetAmount: MoneyCast,
    }

    protected static boot () {
        callTraitMethods(DirectSewRequest, 'boot')
    }

    client () {
        return this.belongsTo(User, 'clientId', 'id')
    }

    creator () {
        return this.belongsTo(User, 'creatorId', 'id')
    }

    measurementProfile () {
        return this.belongsTo(Measurement, 'measurementProfileId', 'id')
    }
}
