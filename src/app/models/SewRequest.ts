import { CastMap, Model, QueryBuilder } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { Bid } from './Bid'
import { HasFashionId } from '@app/traits/HasFashionId'
import { MoneyCast } from './Casts/MoneyCast'
import { User } from './User'

export type SewPostStatus = 'open' | 'closed'

export interface BidGateSpec {
  minRating?: number
  minReliability?: number
  minCompletedJobs?: number
  proOnly?: boolean
  specialismMatchRequired?: boolean
}

/**
 * SewRequest (public sew post)
 *
 * A client's open call for bids — distinct from a direct, tailor-targeted
 * request ([[DirectSewRequest]]). Carries the body, tags, budget spec, tagged
 * public styles, and optional eligibility gates that decide who may bid.
 */
export class SewRequest extends use(HasFashionId, Model) {
  protected static table = 'sew_requests'

  declare id: string
  declare userId: string
  declare body: string
  declare tags?: string[] | null
  declare budgetKind: 'fixed' | 'open'
  declare budgetAmount?: number | null
  declare desiredDeliveryDays?: number | null
  declare location?: string | null
  declare images?: string[] | null
  declare taggedStyleIds?: string[] | null
  declare bidGates?: BidGateSpec | null
  declare status: SewPostStatus
  declare targetGender?: string | null
  declare closedAt: Date | null
  declare acceptedBidId?: string | null
  /** The order the accepted bid produced (§8.x); null until awarded. */
  declare orderId?: string | null
  declare takenDownAt: Date | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    budgetKind: 'budget_kind',
    budgetAmount: 'budget_amount',
    desiredDeliveryDays: 'desired_delivery_days',
    taggedStyleIds: 'tagged_style_ids',
    bidGates: 'bid_gates',
    targetGender: 'target_gender',
    closedAt: 'closed_at',
    acceptedBidId: 'accepted_bid_id',
    orderId: 'order_id',
    takenDownAt: 'taken_down_at',
  }

  protected override casts: CastMap = {
    tags: 'json',
    images: 'json',
    taggedStyleIds: 'json',
    bidGates: 'json',
    budgetAmount: MoneyCast,
  }

  protected static boot() {
    callTraitMethods(SewRequest, 'boot')
  }

  /** Posts open to bids and not taken down. */
  scopeDiscoverable(query: QueryBuilder<SewRequest>): void {
    query.where({ status: 'open' }).whereRaw('taken_down_at IS NULL')
  }

  scopeMatching(query: QueryBuilder<SewRequest>, term: string): void {
    query.whereFullText(['body'], term)
  }

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  bids() {
    return this.hasMany(Bid, 'postId', 'id')
  }
}
