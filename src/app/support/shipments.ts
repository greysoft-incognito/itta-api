import { ProofOfDelivery, Shipment, ShipmentStatus } from '@app/models/Shipment'

import { RequestException } from '@arkstack/common'
import { Rider } from '@app/models/Rider'
import { ShipmentEvent } from '@app/models/ShipmentEvent'

/**
 * Shipment lifecycle (§8.z).
 *
 * Every status change goes through {@link transition} so that no surface can
 * move a shipment without leaving an event behind — `delivered` must be
 * event-backed, never derived. The legality rules live on the model
 * (`Shipment.canTransitionTo`); this module owns the side effects.
 */

export interface TransitionActor {
  role: 'rider' | 'admin' | 'system'
  name?: string | null
}

/**
 * Move a shipment to `next`, writing the audit event in the same breath.
 * Rejects an illegal move with 409 rather than silently no-oping, so a
 * double-tap or a stale client cannot corrupt the trail.
 */
export async function transition(
  shipment: Shipment,
  next: ShipmentStatus,
  actor: TransitionActor,
  extra: { note?: string | null; attributes?: Record<string, unknown> } = {},
): Promise<Shipment> {
  if (!shipment.canTransitionTo(next)) {
    throw new RequestException(`A shipment that is ${shipment.status} cannot become ${next}`, 409)
  }

  const at = new Date().toISOString()

  await shipment.fill({ status: next, ...(extra.attributes ?? {}) }).save()
  await new ShipmentEvent()
    .fill({
      shipmentId: shipment.id,
      status: next,
      at,
      note: extra.note ?? null,
      byRole: actor.role,
      byName: actor.name ?? null,
    })
    .save()

  return shipment
}

/**
 * Validate handover evidence for a leg. Rentals need photos at BOTH ends — the
 * deposit and damage-claim window turn on the item's condition leaving versus
 * coming back — so the requirement is enforced here, server-side, and not left
 * to the client that happens to be uploading.
 */
export function assertProof(
  shipment: Shipment,
  proof: ProofOfDelivery | null,
): ProofOfDelivery | null {
  if (!shipment.proofRequired()) return proof

  if (!proof || !Array.isArray(proof.photos) || proof.photos.length === 0) {
    throw new RequestException(
      'This leg is a rental handover, so at least one condition photo is required',
      422,
    )
  }

  return proof
}

/** Build a proof payload from a validated request body. */
export function proofFrom(data: Record<string, unknown>): ProofOfDelivery | null {
  const photos = Array.isArray(data.photos) ? data.photos.map(String) : []
  const hasAnything = photos.length > 0 || data.recipientName || data.note || data.lat != null

  if (!hasAnything) return null

  return {
    capturedAt: new Date().toISOString(),
    photos,
    recipientName: (data.recipientName as string) ?? null,
    note: (data.note as string) ?? null,
    // Where the device was, when it allowed it. Never required.
    lat: data.lat != null ? Number(data.lat) : null,
    lng: data.lng != null ? Number(data.lng) : null,
  }
}

/**
 * Claim an unassigned shipment for a rider.
 *
 * Two 409s matter here and they say different things: the rider already holds a
 * run (v1 allows exactly one), or another rider won the race. Both are expected
 * outcomes rather than faults, so each returns a message the app can show before
 * refreshing the offer list.
 */
export async function claim(
  shipment: Shipment,
  rider: Rider,
  by: TransitionActor | null = null,
): Promise<Shipment> {
  // `by` set = ops assigning the run; otherwise the rider is accepting an offer.
  if (rider.activeShipmentId) {
    throw new RequestException(
      by
        ? 'This rider is already carrying a run.'
        : 'You are already carrying a run. Finish it before taking another.',
      409,
    )
  }

  // Re-read inside the claim so a stale offer list cannot win a lost race.
  const fresh = await Shipment.query().findOrFail(shipment.id)

  if (fresh.status !== 'unassigned') {
    throw new RequestException(
      by
        ? 'This run is no longer waiting for a rider.'
        : 'Another rider has already taken this run.',
      409,
    )
  }

  const name = await riderName(rider)

  return Shipment.transaction(async () => {
    const claimed = await transition(fresh, 'assigned', by ?? { role: 'rider', name }, {
      attributes: {
        riderId: rider.id,
        assignedAt: new Date().toISOString(),
        rider: {
          role: 'rider',
          id: rider.id,
          name,
          phone: null,
          address: null,
          directions: null,
        },
      },
    })

    await rider.fill({ activeShipmentId: claimed.id }).save()

    return claimed
  })
}

/**
 * Take a run back off its rider before pickup (unresponsive, wrong area), so it
 * returns to the pool for another rider.
 */
export async function unassign(
  shipment: Shipment,
  reason: string,
  by: TransitionActor,
): Promise<Shipment> {
  const rider = shipment.riderId
    ? await Rider.query().where({ id: shipment.riderId }).first()
    : null

  return Shipment.transaction(async () => {
    const released = await transition(shipment, 'unassigned', by, {
      note: reason,
      attributes: { riderId: null, assignedAt: null, rider: null },
    })

    if (rider) await release(rider, 'released')

    return released
  })
}

/** Release a rider from the run they are carrying. */
export async function release(
  rider: Rider,
  outcome: 'delivered' | 'failed' | 'released',
): Promise<void> {
  const attributes: Record<string, unknown> = { activeShipmentId: null }

  if (outcome === 'delivered') attributes.completedRuns = Number(rider.completedRuns ?? 0) + 1

  if (outcome === 'failed') attributes.failedRuns = Number(rider.failedRuns ?? 0) + 1

  await rider.fill(attributes).save()
}

/** The rider's display name, for the event trail and the party snapshot. */
export async function riderName(rider: Rider): Promise<string | null> {
  await rider.load('user')
  const user = rider.getAttribute('user') as { getAttribute?: (k: string) => unknown } | null

  return (user?.getAttribute?.('name') as string) ?? null
}
