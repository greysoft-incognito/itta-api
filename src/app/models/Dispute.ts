import { CastMap, Model } from 'arkormx'

import { DisputeMessage, DisputeParty } from './DisputeMessage'
import { MoneyCast } from './Casts/MoneyCast'
import { Rental } from './Rental'

export type DisputeCategory =
  | 'late-delivery'
  | 'wrong-size-or-fit'
  | 'quality-issue'
  | 'damaged-or-defective'
  | 'no-show'
  | 'refund-request'
  | 'other'

export type DisputeStatus =
  'open' | 'under-review' | 'awaiting-info' | 'resolved-refund' | 'resolved-no-action' | 'closed'

export interface OpenDisputeInput {
  orderId?: string
  rentalId?: string
  openedBy: 'client' | 'provider'
  openedById: string
  authorName: string
  category: DisputeCategory
  body: string
}

/**
 * Dispute
 *
 * A dispute thread on a sew order or a rental. Opened by a participant;
 * resolved by an admin.
 */
export class Dispute extends Model {
  protected static table = 'disputes'

  declare id: string
  declare orderId?: string | null
  declare rentalId?: string | null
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
    rentalId: 'rental_id',
    openedBy: 'opened_by',
    openedById: 'opened_by_id',
    refundAmount: 'refund_amount',
  }

  protected override casts: CastMap = {
    refundAmount: MoneyCast,
  }

  /**
   * Create a dispute with its opening message. Callers run it inside their own
   * transaction alongside the status change on the disputed order or rental.
   */
  static async open(
    input: OpenDisputeInput,
  ): Promise<{ dispute: Dispute; message: DisputeMessage }> {
    const dispute = await new Dispute()
      .fill({
        orderId: input.orderId ?? null,
        rentalId: input.rentalId ?? null,
        openedBy: input.openedBy,
        openedById: input.openedById,
        category: input.category,
        status: 'open',
      })
      .save()
    const message = await new DisputeMessage()
      .fill({
        disputeId: dispute.id,
        party: input.openedBy,
        authorId: input.openedById,
        authorName: input.authorName,
        body: input.body,
      })
      .save()

    return { dispute, message }
  }

  /** The renter is the client side of a rental dispute; the seller is the provider. */
  async rentalPartyFor(userId: string): Promise<Exclude<DisputeParty, 'admin'> | null> {
    if (!this.rentalId) return null

    const rental = await Rental.query().find(this.rentalId)

    if (rental?.clientId === userId) return 'client'

    if (rental?.sellerId === userId) return 'provider'

    return null
  }

  messages() {
    return this.hasMany(DisputeMessage, 'disputeId', 'id')
  }
}
