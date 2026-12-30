import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { HasFashionId } from '@app/traits/HasFashionId'
import { Measurement } from './Measurement'
import type { StyleEventOrderReference } from './StyleEventStyle'
import { MarketplaceOrder } from './MarketplaceOrder'
import { MoneyCast } from './Casts/MoneyCast'
import { User } from './User'

export type DirectSewRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'

/** Who supplies the fabric for a request. */
export const FABRIC_HANDLING = ['market-purchase', 'own-fabric', 'tailor-sources'] as const

export type FabricHandling = (typeof FABRIC_HANDLING)[number]

export interface DesignReference {
  kind: 'catalog' | 'fashion-id' | 'upload' | 'description'
  designId?: string
  fashionId?: string
  photos?: string[]
  description?: string
}

/** The marketplace fabric picked for a request, as it was listed when picked. */
export interface RequestFabricSnapshot {
  listingId: string
  name: string
  imageUrl: string | null
  unitPrice: number
  unit: string | null
  quantity: number
  variant: { id: string; label: string } | null
}

export interface SewRequestShipping {
  international: boolean
  country: string
}

/**
 * DirectSewRequest
 *
 * A client's private commission to a specific tailor — distinct from a public
 * sew post that takes bids. Carries a typed design reference, the budget spec,
 * fabric handling, and an immutable snapshot of the client's measurements at
 * request time. Status follows pending → accepted/declined (tailor) or
 * cancelled (client); `providerRepliedAt` lets the tailor inbox show "replied"
 * without leaving the pending state.
 */
export class DirectSewRequest extends use(HasFashionId, Model) {
  protected static table = 'direct_sew_requests'

  declare id: string
  declare clientId: string
  declare providerId: string
  declare designReference: DesignReference
  declare measurementProfileId?: string | null
  declare snapshotLabel?: string | null
  declare snapshotValues?: Record<string, number> | null
  declare snapshotCompleteness: number
  declare fabricHandling: FabricHandling
  declare fabric?: RequestFabricSnapshot | null
  declare budgetKind: string
  declare budgetAmount?: number | null
  declare desiredDeliveryDate?: Date | string | null
  declare notes?: string | null
  declare shipping?: SewRequestShipping | null
  declare deliveryAddressId?: string | null
  declare styleEvent?: StyleEventOrderReference | null
  declare status: DirectSewRequestStatus
  declare providerRepliedAt?: Date | null
  declare providerReplyMessage?: string | null
  declare orderId?: string | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    clientId: 'client_id',
    providerId: 'provider_id',
    designReference: 'design_reference',
    measurementProfileId: 'measurement_profile_id',
    snapshotLabel: 'snapshot_label',
    snapshotValues: 'snapshot_values',
    snapshotCompleteness: 'snapshot_completeness',
    fabricHandling: 'fabric_handling',
    budgetKind: 'budget_kind',
    budgetAmount: 'budget_amount',
    desiredDeliveryDate: 'desired_delivery_date',
    providerRepliedAt: 'provider_replied_at',
    providerReplyMessage: 'provider_reply_message',
    orderId: 'order_id',
    styleEvent: 'style_event',
    deliveryAddressId: 'delivery_address_id',
  }

  protected override casts: CastMap = {
    designReference: 'json',
    snapshotValues: 'json',
    fabric: 'json',
    shipping: 'json',
    styleEvent: 'json',
    budgetAmount: MoneyCast,
  }

  protected static boot() {
    callTraitMethods(DirectSewRequest, 'boot')
  }

  /**
   * Whether the tailor must quote a price when accepting: the client set no
   * fixed budget, or the piece ships abroad and the quote has to cover shipping.
   */
  needsQuote(): boolean {
    return (
      this.budgetKind !== 'fixed' ||
      this.budgetAmount == null ||
      Boolean(this.shipping?.international)
    )
  }

  /**
   * The client's marketplace order for this request's fabric: the latest paid
   * one, else the latest awaiting payment.
   */
  async latestFabricOrder(): Promise<MarketplaceOrder | null> {
    const placed = () =>
      MarketplaceOrder.query()
        .where({ sewRequestId: this.id, buyerId: this.clientId })
        .orderBy({ createdAt: 'desc' })

    return (
      (await placed().whereIn('status', ['paid', 'fulfilling', 'shipped', 'delivered']).first()) ??
      (await placed().where({ status: 'pending_payment' }).first())
    )
  }

  client() {
    return this.belongsTo(User, 'clientId', 'id')
  }

  provider() {
    return this.belongsTo(User, 'providerId', 'id')
  }

  measurementProfile() {
    return this.belongsTo(Measurement, 'measurementProfileId', 'id')
  }
}
