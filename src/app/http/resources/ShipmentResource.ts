import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * A shipment as both counterparties and the assigned rider see it. `events` is
 * the append-only trail the delivery timeline renders — nothing on this payload
 * is derived from an adjacent signal.
 */
export default class ShipmentResource extends Resource {
  data() {
    const events =
      (this.resource.getAttribute?.('events') as { all?(): unknown[] } | undefined)?.all?.() ?? []

    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      leg: this.leg,
      provider: this.provider,
      status: this.status,

      orderId: this.orderId ?? null,
      rentalId: this.rentalId ?? null,
      marketplaceOrderId: this.marketplaceOrderId ?? null,

      itemSummary: this.itemSummary,
      pickup: this.pickup,
      dropoff: this.dropoff,
      rider: this.rider ?? null,

      riderFee: this.riderFee,
      distanceKm: this.distanceKm ?? null,

      requestedAt: this.requestedAt ?? null,
      assignedAt: this.assignedAt ?? null,
      pickedUpAt: this.pickedUpAt ?? null,
      deliveredAt: this.deliveredAt ?? null,
      dueBy: this.dueBy ?? null,

      proofPickup: this.proofPickup ?? null,
      proofDropoff: this.proofDropoff ?? null,
      failureReason: this.failureReason ?? null,

      events: (events as Record<string, unknown>[]).map((event) => ({
        id: event.id,
        status: event.status,
        at: event.at,
        note: event.note ?? null,
        byRole: event.byRole ?? null,
        byName: event.byName ?? null,
      })),
    }
  }
}
