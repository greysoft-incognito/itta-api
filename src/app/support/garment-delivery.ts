import { cityKey, pricingForCity, quoteDelivery } from 'src/app/support/delivery-pricing'

import { Address } from '@app/models/Address'
import AddressResource from 'src/app/http/resources/AddressResource'
import { RequestException } from '@arkstack/common'
import { TailorProfile } from '@app/models/TailorProfile'

/** What acceptance locked in for the garment-to-client run. */
export interface AcceptedDelivery {
  addressId: string | null
  snapshot: Record<string, unknown> | null
  fee: number | null
}

/**
 * Quote the `garment-to-client` run and snapshot the address it was quoted
 * against. Acceptance must never fail for want of a delivery address — the
 * client may not have one yet — so a missing address yields a null fee and
 * the order is quoted later, rather than blocking the conversion.
 *
 * @param clientUserId    The client who owns the address.
 * @param tailorProfileId The tailor profile sewing the order.
 * @param addressId       The client's chosen delivery address, if any.
 */
export async function quoteGarmentDelivery(
  clientUserId: string,
  tailorProfileId: string,
  addressId: string | null,
): Promise<AcceptedDelivery> {
  if (!addressId) return { addressId: null, snapshot: null, fee: null }

  const address = await Address.query().where({ id: addressId, userId: clientUserId }).first()

  if (!address) throw new RequestException('Delivery address not found', 422)

  // v1 banding: neither end is geocoded at acceptance (the tailor's
  // location is a free-text string, not an Address), so the quote uses the
  // zone ladder rather than a real distance. Same city bands as cross-town
  // — Lagos alone spans ~40km, so "same city" is not "same area" — and a
  // different city bands as outskirts. §8.z requires a re-quote at charge
  // time regardless, and Itta absorbs the drift in between.
  const tailor = await TailorProfile.query().find(tailorProfileId)
  const sameCity =
    cityKey(tailor?.location).includes(cityKey(address.city)) && Boolean(cityKey(address.city))

  const card = await pricingForCity(address.city)
  const quote = quoteDelivery(
    { leg: 'garment-to-client', zone: sameCity ? 'cross-town' : 'outskirts' },
    card,
  )

  return {
    addressId: address.id,
    // People move; the run must use the address as agreed at acceptance.
    snapshot: new AddressResource(address).data() as Record<string, unknown>,
    fee: quote.shippingFee,
  }
}
