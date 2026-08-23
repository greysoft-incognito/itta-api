import { DeliveryLeg, Shipment, ShipmentParty } from '@app/models/Shipment'
import { pricingForCity, quoteDelivery } from './delivery-pricing'

import { ClientProfile } from '@app/models/ClientProfile'
import { Job } from '@app/models/Job'
import { ShipmentEvent } from '@app/models/ShipmentEvent'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'

/**
 * Shipment creation (§8.z).
 *
 * Shipments are always created in `draft` and the HOLDING PARTY calls
 * `request-pickup` to offer them. Never auto-offer: the record exists long
 * before the item is physically ready, and a rider dispatched to an unfinished
 * garment is a wasted run and a bad first impression for the network.
 *
 * A party's `id` is the counterparty's **User id**, not a profile id, so
 * visibility checks are a straight comparison against the authenticated user and
 * survive a person switching profiles mid-order.
 */

/** The live shipment for a record + leg, if one already exists. */
export async function existingShipment(
  leg: DeliveryLeg,
  keys: { orderId?: string | null; rentalId?: string | null; marketplaceOrderId?: string | null },
): Promise<Shipment | null> {
  return Shipment.query()
    .where({ leg })
    .when(Boolean(keys.orderId), (q) => q.where({ orderId: keys.orderId }))
    .when(Boolean(keys.rentalId), (q) => q.where({ rentalId: keys.rentalId }))
    .when(Boolean(keys.marketplaceOrderId), (q) =>
      q.where({ marketplaceOrderId: keys.marketplaceOrderId }),
    )
    .whereNotIn('status', ['cancelled', 'failed'])
    .first()
}

/** Record the opening event so even a draft carries a trail. */
async function openTrail(shipment: Shipment): Promise<Shipment> {
  await new ShipmentEvent()
    .fill({
      shipmentId: shipment.id,
      status: 'draft',
      at: new Date().toISOString(),
      note: 'Shipment created',
      byRole: 'system',
      byName: null,
    })
    .save()

  return shipment
}

/** A party snapshot built from a user, with the address text a rider works from. */
function partyFrom(
  role: ShipmentParty['role'],
  user: User | null,
  address: Record<string, unknown> | null,
): ShipmentParty {
  return {
    role,
    id: user?.id ?? '',
    name: (user?.getAttribute('name') as string) ?? '',
    // Riders phone ahead; this is the single most-used field on a run.
    phone: user?.phone ?? null,
    address,
    directions: (address?.line2 as string) ?? null,
  }
}

/**
 * Split a locked customer figure into the rider's cut and Itta's margin,
 * preserving the ratio the rate card would have produced.
 *
 * The fee was quoted and LOCKED at bid acceptance (P18C), so the run must split
 * that figure rather than re-price it — re-quoting here would charge the client
 * something other than what they agreed to.
 */
function splitLockedFee(
  locked: number | null,
  quoted: { riderFee: number; platformFee: number; shippingFee: number },
): { riderFee: number; platformFee: number } {
  if (!locked || quoted.shippingFee <= 0) {
    return { riderFee: quoted.riderFee, platformFee: quoted.platformFee }
  }

  const riderFee = Math.round(locked * (quoted.riderFee / quoted.shippingFee))

  return { riderFee, platformFee: locked - riderFee }
}

/**
 * The `garment-to-client` leg: the finished piece, tailor → client.
 *
 * Created when the order reaches its final sewing milestone. Idempotent — a
 * milestone can be re-advanced, and a second draft would offer the same garment
 * to two riders.
 */
export async function createGarmentShipment(order: Job): Promise<Shipment | null> {
  const existing = await existingShipment('garment-to-client', { orderId: order.id })
  if (existing) return existing

  const tailorProfile = order.providerId ? await TailorProfile.query().find(order.providerId) : null
  const clientProfile = order.clientId ? await ClientProfile.query().find(order.clientId) : null

  const tailorUser = tailorProfile ? await User.query().find(tailorProfile.userId) : null
  const clientUser = clientProfile ? await User.query().find(clientProfile.userId) : null

  const address = (order.deliveryAddress ?? null) as Record<string, unknown> | null
  const city = (address?.city as string) ?? null

  // If acceptance never captured an address there is no locked fee, so the run
  // is priced now and the drift is Itta's to absorb (§8.z).
  const card = await pricingForCity(city)
  const quoted = quoteDelivery({ leg: 'garment-to-client', zone: 'cross-town' }, card)
  const { riderFee, platformFee } = splitLockedFee(order.deliveryFee ?? null, quoted)

  const shipment = await new Shipment()
    .fill({
      leg: 'garment-to-client',
      provider: 'itta-rider',
      status: 'draft',
      orderId: order.id,
      itemSummary: order.title || 'Finished garment',
      pickup: partyFrom('tailor', tailorUser, null),
      dropoff: partyFrom('client', clientUser, address),
      riderFee,
      platformFee,
      city: city ? String(city).toLowerCase() : null,
      dueBy: order.hardStopDate ?? null,
    })
    .save()

  return openTrail(shipment)
}
