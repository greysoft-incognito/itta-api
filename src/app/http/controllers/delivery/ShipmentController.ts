import { MILESTONE_STAGES, stageIndex } from 'src/app/support/orders'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Job } from '@app/models/Job'
import { Rental } from '@app/models/Rental'
import { OrderMilestone } from '@app/models/OrderMilestone'
import { RequestException } from '@arkstack/common'
import { Shipment } from '@app/models/Shipment'
import ShipmentCollection from 'src/app/http/resources/ShipmentCollection'
import ShipmentResource from 'src/app/http/resources/ShipmentResource'
import { perPage } from '@arkstack/common'
import { release, transition } from 'src/app/support/shipments'
import { Rider } from '@app/models/Rider'
import { can } from 'src/app/support/permissions'

/** The milestone a garment collection implies has been completed. */
const SEWING_STAGE = 'sewing-in-progress'

/**
 * ShipmentController
 *
 * The counterparty side of a run (§8.z) — the client, tailor or seller whose
 * item is being moved, as opposed to the rider carrying it.
 *
 * Visibility is by User id held on the party snapshots, so it survives a person
 * switching profiles mid-order, and the assigned rider sees their own run
 * through the rider surface instead.
 */
export default class ShipmentController extends BaseController {
  /** GET /me/shipments — every run this user is a counterparty to. */
  async index() {
    const userId = this.userId()

    const shipments = await Shipment.query()
      .whereRaw(`("pickup" ->> 'id' = ? or "dropoff" ->> 'id' = ?)`, [userId, userId])
      .when(Boolean(this.query.status), (q) => q.where({ status: String(this.query.status) }))
      .when(Boolean(this.query.leg), (q) => q.where({ leg: String(this.query.leg) }))
      .when(Boolean(this.query.city), (q) =>
        q.where({ city: String(this.query.city).toLowerCase() }),
      )
      .with(['events', 'fashionId'])
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new ShipmentCollection(shipments).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /shipments/:shipment — both counterparties and the assigned rider only.
   *
   * @param shipment
   */
  @Bind()
  async show(shipment: Shipment) {
    await this.assertVisible(shipment)
    await shipment.load(['events', 'fashionId'])

    return new ShipmentResource(shipment).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * POST /shipments/:shipment/request-pickup — draft → unassigned.
   *
   * Only the HOLDING party may offer a run: whoever physically has the item
   * decides when it is ready, which is exactly why creation never auto-offers.
   *
   * @param shipment
   */
  @Bind()
  async requestPickup(shipment: Shipment) {
    const userId = this.userId()

    if (shipment.pickup?.id !== userId) {
      throw new RequestException('Only the party holding the item can request a pickup', 403)
    }

    await transition(
      shipment,
      'unassigned',
      { role: 'system' },
      {
        note: 'Pickup requested',
        attributes: { requestedAt: new Date().toISOString() },
      },
    )

    // §8.z rule 8: a garment being collected implies sewing is finished, but the
    // milestone can still read behind. The frontend deliberately will not infer
    // this — deriving state from adjacent signals is what the timeline rewrite
    // removed — so the backend moves it.
    if (shipment.leg === 'garment-to-client' && shipment.orderId) {
      await this.advanceSewing(shipment.orderId)
    }

    await shipment.load(['events', 'fashionId'])

    return new ShipmentResource(shipment).additional({
      status: 'success',
      message: 'Pickup requested',
      code: 200,
    })
  }

  /**
   * PATCH /shipments/:shipment/cancel — only before a rider has collected.
   *
   * @param shipment
   */
  @Bind()
  async cancel(shipment: Shipment) {
    await this.assertVisible(shipment)
    const { reason } = await this.validate({ reason: ['nullable', 'string'] })

    // Once the item is in a rider's hands, cancelling is a delivery failure or a
    // dispute — not a quiet withdrawal.
    if (!shipment.canTransitionTo('cancelled')) {
      throw new RequestException(
        'This run has already been collected and can no longer be cancelled',
        409,
      )
    }

    const byOps = ![shipment.pickup?.id, shipment.dropoff?.id].includes(this.userId())
    // An assigned run frees its rider, or they could never take another.
    const rider = shipment.riderId
      ? await Rider.query().where({ id: shipment.riderId }).first()
      : null

    await transition(
      shipment,
      'cancelled',
      { role: byOps ? 'admin' : 'system' },
      {
        note: reason ? String(reason) : byOps ? 'Cancelled by ops' : 'Cancelled by a counterparty',
      },
    )

    if (rider) await release(rider, 'released')
    await shipment.load(['events', 'fashionId'])

    return new ShipmentResource(shipment).additional({
      status: 'success',
      message: 'Run cancelled',
      code: 200,
    })
  }

  /**
   * GET /orders/:job/shipments — the runs attached to a sew order.
   *
   * @param job
   */
  @Bind()
  async forOrder(job: Job) {
    const shipments = await Shipment.query()
      .where({ orderId: job.id })
      .with(['events', 'fashionId'])
      .orderBy([{ createdAt: 'asc' }, { id: 'asc' }])
      .get()

    for (const shipment of shipments.all()) await this.assertVisible(shipment)

    return new ShipmentCollection(shipments).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /me/rentals/:rental/shipments — the two runs of a rental round trip.
   *
   * @param rental
   */
  @Bind()
  async forRental(rental: Rental) {
    const shipments = await Shipment.query()
      .where({ rentalId: rental.id })
      .with(['events', 'fashionId'])
      .orderBy([{ createdAt: 'asc' }, { id: 'asc' }])
      .get()

    for (const shipment of shipments.all()) await this.assertVisible(shipment)

    return new ShipmentCollection(shipments).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Mark the sewing milestone reached, backfilling any earlier stage that is
   * still open so "milestones complete in order" stays true. Each backfilled row
   * carries a note saying it was inferred, rather than pretending it was logged.
   */
  private async advanceSewing(orderId: string): Promise<void> {
    const order = await Job.query().find(orderId)

    if (!order) return

    if (stageIndex(order.currentStage ?? '') >= stageIndex(SEWING_STAGE)) return

    const now = new Date().toISOString()
    const upTo = MILESTONE_STAGES.slice(0, stageIndex(SEWING_STAGE) + 1).map((m) => m.stage)

    await Job.transaction(async () => {
      for (const stage of upTo) {
        const milestone = await OrderMilestone.query().where({ orderId, stage }).first()

        if (!milestone || milestone.reachedAt) continue

        await milestone
          .fill({ reachedAt: now, note: 'Inferred when the garment was collected for delivery.' })
          .save()
      }

      await order.fill({ currentStage: SEWING_STAGE }).save()
    })
  }

  /** Both counterparties may read a run; anyone else may not know it exists. */
  private async assertVisible(shipment: Shipment): Promise<void> {
    const userId = this.userId()
    const parties = [shipment.pickup?.id, shipment.dropoff?.id]

    // Dispatch staff see (and can cancel) every run from the ops board.
    if (!parties.includes(userId) && !(await this.isDispatcher())) {
      throw new RequestException('You are not a party to this shipment', 403)
    }
  }

  private isDispatcher(): Promise<boolean> {
    return can(this.ctx.req.user!, 'delivery.manage')
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}
