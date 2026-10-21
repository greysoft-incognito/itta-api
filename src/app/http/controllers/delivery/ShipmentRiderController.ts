import {
  assertProof,
  claim,
  proofFrom,
  release,
  riderName,
  transition,
} from 'src/app/support/shipments'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { RequestException } from '@arkstack/common'
import { Rider } from '@app/models/Rider'
import { Shipment } from '@app/models/Shipment'
import { ShipmentEvent } from '@app/models/ShipmentEvent'
import ShipmentResource from 'src/app/http/resources/ShipmentResource'

/**
 * ShipmentRiderController
 *
 * The five actions a rider performs on a run (§8.z). Every one of them writes a
 * `ShipmentEvent`, because the client's delivery timeline renders real events —
 * `delivered` is never derived from an adjacent signal.
 */
export default class ShipmentRiderController extends BaseController {
  /**
   * POST /shipments/:shipment/accept — claim an offered run.
   *
   * 409s when another rider won the race, or when this rider already holds a
   * run. Both are expected outcomes, not faults: the app shows the message and
   * refreshes the offer list.
   *
   * @param shipment
   */
  @Bind()
  async accept(shipment: Shipment) {
    const claimed = await claim(shipment, this.rider())

    return this.respond(claimed, 'Run accepted')
  }

  /**
   * POST /shipments/:shipment/decline — pass on an offer.
   *
   * Declining is deliberately NOT a state change: the run stays unassigned and
   * available to everyone else. It is recorded so the dispatch board can see a
   * run nobody wants.
   *
   * @param shipment
   */
  @Bind()
  async decline(shipment: Shipment) {
    const { reason } = await this.validate({ reason: ['nullable', 'string'] })
    const rider = this.rider()

    if (shipment.status !== 'unassigned') {
      throw new RequestException('This run is no longer on offer.', 409)
    }

    await this.event(shipment, 'unassigned', rider, reason ? `Declined: ${reason}` : 'Declined')

    return this.respond(shipment, 'Offer declined')
  }

  /**
   * POST /shipments/:shipment/pickup — collected, proof captured at origin.
   *
   * @param shipment
   */
  @Bind()
  async pickup(shipment: Shipment) {
    const data = await this.proofPayload()

    this.assertCarrier(shipment)

    const proof = assertProof(shipment, proofFrom(data))

    await transition(shipment, 'picked-up', await this.actor(), {
      note: (data.note as string) ?? null,
      attributes: { pickedUpAt: new Date().toISOString(), proofPickup: proof },
    })

    return this.respond(shipment, 'Collected')
  }

  /**
   * POST /shipments/:shipment/deliver — handed over, proof captured at
   * destination. This is what makes `delivered` event-backed.
   *
   * @param shipment
   */
  @Bind()
  async deliver(shipment: Shipment) {
    const data = await this.proofPayload()
    const rider = this.assertCarrier(shipment)

    const proof = assertProof(shipment, proofFrom(data))

    await Shipment.transaction(async () => {
      await transition(shipment, 'delivered', await this.actor(), {
        note: (data.note as string) ?? null,
        attributes: { deliveredAt: new Date().toISOString(), proofDropoff: proof },
      })
      await release(rider, 'delivered')
    })

    return this.respond(shipment, 'Delivered')
  }

  /**
   * POST /shipments/:shipment/fail — attempted, could not complete.
   *
   * @param shipment
   */
  @Bind()
  async fail(shipment: Shipment) {
    const data = await this.validate({
      reason: ['required', 'string'],
      photos: ['nullable', 'array'],
    })
    const rider = this.assertCarrier(shipment)

    await Shipment.transaction(async () => {
      await transition(shipment, 'failed', await this.actor(), {
        note: String(data.reason),
        attributes: {
          failureReason: String(data.reason),
          proofDropoff: proofFrom({ ...data, note: data.reason }),
        },
      })
      await release(rider, 'failed')
    })

    return this.respond(shipment, 'Run marked failed')
  }

  private async proofPayload(): Promise<Record<string, unknown>> {
    return this.validate({
      photos: ['nullable', 'array'],
      recipientName: ['nullable', 'string'],
      note: ['nullable', 'string'],
      lat: ['nullable', 'numeric'],
      lng: ['nullable', 'numeric'],
    })
  }

  /** Only the rider carrying a run may advance it. */
  private assertCarrier(shipment: Shipment): Rider {
    const rider = this.rider()

    if (shipment.riderId !== rider.id) {
      throw new RequestException('You are not carrying this run', 403)
    }

    return rider
  }

  private async actor() {
    const rider = this.rider()

    return { role: 'rider' as const, name: await riderName(rider) }
  }

  /** Record an event without moving the shipment (a decline). */
  private async event(shipment: Shipment, status: Shipment['status'], rider: Rider, note: string) {
    await new ShipmentEvent()
      .fill({
        shipmentId: shipment.id,
        status,
        at: new Date().toISOString(),
        note,
        byRole: 'rider',
        byName: await riderName(rider),
      })
      .save()
  }

  private rider(): Rider {
    return (this.ctx.req as unknown as { rider: Rider }).rider
  }

  private async respond(shipment: Shipment, message: string) {
    await shipment.load(['events', 'fashionId'])

    return new ShipmentResource(shipment).additional({
      status: 'success',
      message,
      code: 200,
    })
  }
}
