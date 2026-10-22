import { initializeTransaction } from './paystack'
import { createRentalOutShipment } from './create-shipment'
import { randomUUID } from 'node:crypto'

import { Rental } from '@app/models/Rental'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { notify } from './events'
import { toSubunit } from './payments'

export interface RentalPaymentInit {
  reference: string
  authorizationUrl: string
  accessCode: string
}

/**
 * Initialise a Paystack charge for a pending rental booking (deposit + fee). The
 * `rent_` reference prefix routes confirmation to {@link applyRentalPayment} on
 * the shared charge webhook, distinct from marketplace orders and subscriptions.
 * The reference is stamped on the booking so the webhook/verify can find it.
 */
export async function initRentalPayment(
  userId: string,
  rentalId: string,
): Promise<RentalPaymentInit> {
  const rental = await Rental.query().where({ id: rentalId }).first()

  if (!rental) throw new RequestException('Rental not found', 404)

  if (rental.clientId !== userId) throw new RequestException('This is not your booking', 403)

  if (rental.status !== 'pending_payment')
    throw new RequestException('This booking is not awaiting payment', 422)

  const buyer = await User.query().findOrFail(userId)
  const reference = `rent_${rental.id}_${randomUUID().slice(0, 8)}`

  const init = await initializeTransaction({
    email: buyer.email,
    amountSubunit: toSubunit(Number(rental.total ?? 0)),
    reference,
    currency: rental.currency ?? 'NGN',
    metadata: { rentalId: rental.id, clientId: userId },
  })

  await rental.fill({ paymentReference: reference }).save()

  return { reference, authorizationUrl: init.authorizationUrl, accessCode: init.accessCode }
}

/**
 * Confirm a rental booking from a verified charge, idempotently. The
 * `pending_payment`→`confirmed` transition is the guard: a replayed webhook (or a
 * verify racing it) finds the booking already confirmed and no-ops. Returns the
 * booking when the reference is a known rental, else null (so the caller can fall
 * through to other charge handlers).
 */
export async function applyRentalPayment(reference: string): Promise<Rental | null> {
  const rental = await Rental.query().where({ paymentReference: reference }).first()

  if (!rental) return null

  if (rental.status !== 'pending_payment') return rental

  await rental.fill({ status: 'confirmed' }).save()

  // §8.z: the outbound run exists once the booking is paid — as a DRAFT. The
  // owner offers it when the piece is actually ready to leave.
  await createRentalOutShipment(rental)

  const itemName = (rental.itemSnapshot as { name?: string } | null)?.name ?? 'your rental'

  await notify({
    userId: rental.clientId,
    recipientRole: 'client',
    type: 'rental-confirmed',
    title: 'Rental confirmed',
    description: `Payment received — ${itemName} is booked. Pick up on your start date.`,
    dedupeKey: `rental-confirmed:${rental.id}`,
  })
  await notify({
    userId: rental.sellerId,
    recipientRole: 'seller',
    type: 'rental-booked',
    title: 'New rental booking',
    description: 'A renter has paid for one of your items.',
    dedupeKey: `rental-booked:${rental.id}`,
  })

  return rental
}
