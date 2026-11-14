import { acceptDamageClaim, bookRental, openDamageDispute, transition } from '@app/support/rentals'

import { Address } from '@app/models/Address'
import AddressResource from 'src/app/http/resources/AddressResource'
import { BaseController } from '@controllers/BaseController'
import { createRentalReturnShipment } from 'src/app/support/create-shipment'
import { pricingForCity, quoteDelivery } from 'src/app/support/delivery-pricing'
import { Rental } from '@app/models/Rental'
import RentalCollection from '../../resources/RentalCollection'
import RentalResource from '../../resources/RentalResource'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { initRentalPayment } from '@app/support/rental-payments'

/**
 * RentalBookingController
 *
 * The renter's side of rentals: create a booking, list/inspect their bookings,
 * and drive the lifecycle they own — pay, collect, return, cancel, and respond
 * to a damage claim (accept or dispute). All scoped to the authenticated renter.
 */
export default class RentalBookingController extends BaseController {
  /** POST /me/rentals — book an item for a date window. */
  async book() {
    const data = await this.validate({
      itemId: ['required', 'string'],
      startDate: ['required', 'string'],
      endDate: ['required', 'string'],
      termsVersion: ['nullable', 'string'],
      termsAcceptedAt: ['nullable', 'string'],
      deliveryAddressId: ['nullable', 'string'],
    })

    const delivery = await this.quoteRoundTrip(
      data.deliveryAddressId ? String(data.deliveryAddressId) : null,
    )

    const rental = await bookRental(this.userId(), {
      itemId: String(data.itemId),
      startDate: String(data.startDate),
      endDate: String(data.endDate),
      termsVersion: data.termsVersion ? String(data.termsVersion) : undefined,
      termsAcceptedAt: data.termsAcceptedAt ? String(data.termsAcceptedAt) : undefined,
      deliveryFee: delivery.fee,
      deliveryAddressId: delivery.addressId,
      deliveryAddress: delivery.snapshot,
    })

    return new RentalResource(rental)
      .additional({
        status: 'success',
        message: 'Rental booked',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** GET /me/rentals — the renter's bookings, newest first. */
  async mine() {
    const rentals = (
      await Rental.query()
        .where({ clientId: this.userId() })
        .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
        .get()
    ).all()

    return new RentalCollection(rentals).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/rentals/:rental — one of the renter's bookings. */
  async show() {
    const rental = await this.ownedRental()

    return new RentalResource(rental).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /me/rentals/:rental/pay — initialise a Paystack charge (deposit + fee).
   *  The booking confirms on the charge webhook / verify, not here. */
  async pay() {
    const init = await initRentalPayment(this.userId(), String(this.params.rental))

    return { status: 'success', message: 'Payment initialized', code: 201, data: init }
  }

  /** POST /me/rentals/:rental/collect — renter has the item. */
  async collect() {
    const rental = await this.ownedRental()

    if (rental.status !== 'confirmed')
      throw new RequestException('Only a confirmed booking can be collected', 422)

    const collected = await transition(rental, 'collected')

    // §8.z: the return run exists once the renter actually holds the piece. It
    // stays a draft until they offer it at the end of the hire.
    await createRentalReturnShipment(collected)

    return new RentalResource(collected).additional({
      status: 'success',
      message: 'Marked as collected',
      code: 200,
    })
  }

  /** POST /me/rentals/:rental/return — renter dropped the item back. */
  async markReturned() {
    const rental = await this.ownedRental()

    if (rental.status !== 'collected' && rental.status !== 'overdue') {
      throw new RequestException('Only a collected booking can be returned', 422)
    }

    return new RentalResource(await transition(rental, 'returned')).additional({
      status: 'success',
      message: 'Marked as returned',
      code: 200,
    })
  }

  /** POST /me/rentals/:rental/cancel — release a still-unpaid window. */
  async cancel() {
    const rental = await this.ownedRental()

    if (rental.status !== 'pending_payment')
      throw new RequestException('Only an unpaid booking can be cancelled', 422)

    return new RentalResource(await transition(rental, 'cancelled')).additional({
      status: 'success',
      message: 'Booking cancelled',
      code: 200,
    })
  }

  /** POST /me/rentals/:rental/accept-claim — accept the seller's damage claim. */
  async acceptClaim() {
    const rental = await this.ownedRental()

    if (rental.status !== 'damage_claimed')
      throw new RequestException('No open damage claim to accept', 422)

    return new RentalResource(await acceptDamageClaim(rental)).additional({
      status: 'success',
      message: 'Claim accepted',
      code: 200,
    })
  }

  /** POST /me/rentals/:rental/dispute — contest the seller's damage claim. */
  async dispute() {
    const data = await this.validate({ reason: ['required', 'string', 'min:10'] })
    const rental = await this.ownedRental()

    if (rental.status !== 'damage_claimed')
      throw new RequestException('No open damage claim to dispute', 422)

    const renter = await User.query().findOrFail(this.ctx.req.user!.id)
    const updated = await openDamageDispute(
      rental,
      String(data.reason),
      String(renter.getAttribute('name') ?? ''),
    )

    return new RentalResource(updated).additional({
      status: 'success',
      message: 'Dispute opened',
      code: 200,
    })
  }

  private async ownedRental(): Promise<Rental> {
    const rental = await Rental.query()
      .where({ id: String(this.params.rental) })
      .first()

    if (!rental) throw new RequestException('Rental not found', 404)

    if (rental.clientId !== this.userId())
      throw new RequestException('This is not your booking', 403)

    return rental
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }

  /**
   * Quote the rental round trip — BOTH runs as one figure, which is what the
   * renter is charged (see `config/charge.ts`). No address means no delivery: a
   * renter may be collecting in person, so booking must not require one.
   */
  private async quoteRoundTrip(addressId: string | null) {
    if (!addressId) return { addressId: null, snapshot: null, fee: null }

    const address = await Address.query().where({ id: addressId, userId: this.userId() }).first()

    if (!address) throw new RequestException('Delivery address not found', 422)

    const card = await pricingForCity(address.city)
    const quote = quoteDelivery({ leg: 'rental-out', zone: 'cross-town', roundTrip: true }, card)

    return {
      addressId: address.id,
      snapshot: new AddressResource(address).data() as Record<string, unknown>,
      fee: quote.shippingFee,
    }
  }
}
