import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { DirectSewRequest } from './DirectSewRequest'
import { HasFashionId } from '@app/traits/HasFashionId'
import { JobFactory } from 'src/database/factories/JobFactory'
import { MoneyCast } from './Casts/MoneyCast'
import { OrderExtension } from './OrderExtension'
import { OrderMilestone } from './OrderMilestone'
import { OrderReview } from './OrderReview'

export type OrderStatus = 'pending_payment' | 'active' | 'completed' | 'disputed' | 'cancelled'

/**
 * Job (order)
 *
 * The canonical order created when a bid is accepted or a direct request is
 * taken on. Owns the commercial terms, scheduling dates, lifecycle status, and
 * the normalized milestone set. It waits in `pending_payment` until the client
 * pays {@link Job.amountDue}(), then becomes `active`.
 */
export class Job extends use(HasFashionId, Model) {
  protected static table = 'jobs'
  protected static factoryClass = JobFactory

  declare id: string
  declare title: string
  declare status: OrderStatus
  declare price?: number
  declare postId?: string
  declare currentStage?: string
  declare promisedDate?: string
  declare originalPromisedDate?: string
  declare deliveredDate?: string
  declare etaDays?: number
  declare startDate?: string
  declare dueDate?: string
  declare hardStopDate?: string
  declare progress?: number
  declare clientName?: string
  declare providerName?: string
  declare selectedBidId?: string
  declare clientId?: string
  declare providerType?: string
  declare providerId?: string
  declare durationDays?: number
  declare endDate?: string
  declare progressUpdates?: Record<string, unknown>[]
  /**
   * Delivery, quoted and LOCKED at bid acceptance (§8.z). `deliveryAddress`
   * snapshots the address as agreed — people move, and the run must use what
   * both sides saw when the client committed.
   */
  declare deliveryAddressId?: string | null
  declare deliveryAddress?: Record<string, unknown> | null
  declare deliveryFee?: number | null
  declare paymentReference?: string | null
  declare paidAt?: Date | string | null
  declare createdAt: Date
  declare updatedAt: Date

  protected override casts: CastMap = {
    progressUpdates: 'json',
    deliveryAddress: 'json',
    price: MoneyCast,
    deliveryFee: MoneyCast,
  }

  protected static boot() {
    callTraitMethods(Job, 'boot')
  }

  /** What the client pays to start the order: the agreed price plus delivery. */
  amountDue(): number {
    return Number(this.price ?? 0) + Number(this.deliveryFee ?? 0)
  }

  milestones() {
    return this.hasMany(OrderMilestone, 'orderId', 'id')
  }

  extensions() {
    return this.hasMany(OrderExtension, 'orderId', 'id')
  }

  review() {
    return this.hasOne(OrderReview, 'orderId', 'id')
  }

  /** The direct sew request this order was accepted from, if any. */
  directRequest() {
    return this.hasOne(DirectSewRequest, 'orderId', 'id')
  }

  /** Load the direct request along with the marketplace order for its fabric. */
  async loadDirectRequest(): Promise<void> {
    await this.load('directRequest')
    const request = this.getAttribute('directRequest') as DirectSewRequest | null

    request?.setAttribute('fabricOrder' as never, (await request.latestFabricOrder()) as never)
  }

  /** The profile fulfilling this order (TailorProfile today; polymorphic). */
  provider() {
    return this.morphTo('provider', 'providerType', 'providerId')
  }
}
