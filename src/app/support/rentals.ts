import { randomBytes } from 'node:crypto'

import { RequestException, config } from '@arkstack/common'
import { Dispute } from '@app/models/Dispute'
import { Rental, RentalDamageClaim, RentalItemSnapshot, RentalStatus } from '@app/models/Rental'
import { RentalItem } from '@app/models/RentalItem'
import { getSetting, setSetting } from './settings'

// Booking statuses whose date windows block a new booking (and surface as
// `bookedWindows` on the item). Returned/completed/cancelled/disputed windows
// are free again.
const ACTIVE_WINDOW_STATUSES: RentalStatus[] = [
  'pending_payment',
  'confirmed',
  'collected',
  'overdue',
]

export interface DateWindow {
  startDate: string
  endDate: string
}

/** Inclusive day count between two ISO `YYYY-MM-DD` dates (0 if invalid/reversed). */
export function daysBetween(start: string, end: string): number {
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()

  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 0

  return Math.floor((e - s) / 86_400_000) + 1
}

/** A display Fashion ID for a rental row. Not part of the polymorphic registry. */
export function rentalFashionId(prefix: 'RNT' | 'RBK'): string {
  return `ITT-${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`
}

/** Freeze the item's display-critical fields onto a booking. */
export function snapshotOf(item: RentalItem): RentalItemSnapshot {
  return {
    name: item.name,
    swatch: item.swatch,
    imageUrl: item.imageUrl ?? undefined,
    pricePerDay: Number(item.pricePerDay ?? 0),
    deposit: Number(item.deposit ?? 0),
    category: item.category,
  }
}

/** Active (blocking) booked windows for an item, oldest first. */
export async function bookedWindowsFor(itemId: string): Promise<DateWindow[]> {
  const rows = (
    await Rental.query()
      .where({ itemId })
      .whereIn('status', ACTIVE_WINDOW_STATUSES)
      .orderBy([{ startDate: 'asc' }])
      .get()
  ).all()

  return rows.map((r) => ({
    startDate: String(r.getAttribute('startDate')),
    endDate: String(r.getAttribute('endDate')),
  }))
}

function windowsOverlap(aStart: string, aEnd: string, windows: DateWindow[]): boolean {
  const s = new Date(aStart).getTime()
  const e = new Date(aEnd).getTime()

  return windows.some((w) => {
    const ws = new Date(w.startDate).getTime()
    const we = new Date(w.endDate).getTime()

    return s <= we && e >= ws
  })
}

export interface BookInput {
  itemId: string
  startDate: string
  endDate: string
  termsVersion?: string
  termsAcceptedAt?: string
  /**
   * The round-trip delivery quote (§8.z) covering BOTH the `rental-out` and
   * `rental-return` runs. Whether it joins this charge or is collected later is
   * `config/charge.ts`; it is stored on the booking either way so the amount
   * owed is known from the moment the renter agreed to it.
   */
  deliveryFee?: number | null
  /** The address both runs use, and its snapshot at booking. */
  deliveryAddressId?: string | null
  deliveryAddress?: Record<string, unknown> | null
}

/**
 * Create a `pending_payment` booking against an item, validating the window
 * against the item's min/max days and existing active bookings. Fee = days ×
 * pricePerDay; total = fee + deposit (+ delivery, when `config/charge.ts` puts
 * the delivery fee at booking — the default).
 */
export async function bookRental(clientId: string, input: BookInput): Promise<Rental> {
  const item = await RentalItem.query().where({ id: input.itemId, published: true }).first()

  if (!item) throw new RequestException('Rental item not found', 404)

  const days = daysBetween(input.startDate, input.endDate)

  if (days <= 0) throw new RequestException('End date must be on or after the start date', 422)

  if (days < item.minDays)
    throw new RequestException(
      `Minimum rental is ${item.minDays} day${item.minDays === 1 ? '' : 's'}`,
      422,
    )

  if (days > item.maxDays)
    throw new RequestException(
      `Maximum rental is ${item.maxDays} day${item.maxDays === 1 ? '' : 's'}`,
      422,
    )

  const windows = await bookedWindowsFor(item.id)

  if (windowsOverlap(input.startDate, input.endDate, windows)) {
    throw new RequestException('That window overlaps an existing booking', 422)
  }

  const rentalFee = Number(item.pricePerDay ?? 0) * days
  const deposit = Number(item.deposit ?? 0)
  const deliveryFee = Math.max(0, Math.round(Number(input.deliveryFee ?? 0)))

  // The deposit is refundable; the delivery fee never is — it pays for runs that
  // were actually ridden — so it is added to `total` rather than to `deposit`.
  const chargeAt = config('charge.rental.deliveryFee', 'booking')
  const upfrontDelivery = chargeAt === 'booking' ? deliveryFee : 0

  return new Rental()
    .fill({
      fashionId: rentalFashionId('RBK'),
      itemId: item.id,
      clientId,
      sellerId: item.sellerId,
      itemSnapshot: snapshotOf(item),
      startDate: input.startDate,
      endDate: input.endDate,
      rentalFee,
      deposit,
      deliveryFee: deliveryFee || null,
      deliveryAddressId: input.deliveryAddressId ?? null,
      deliveryAddress: input.deliveryAddress ?? null,
      total: rentalFee + deposit + upfrontDelivery,
      currency: 'NGN',
      status: 'pending_payment',
      termsVersion: input.termsVersion ?? null,
      termsAcceptedAt: input.termsAcceptedAt ?? null,
    })
    .save()
}

/** Stamp a status transition, recording the matching timestamp. */
export async function transition(rental: Rental, status: RentalStatus): Promise<Rental> {
  const patch: Record<string, unknown> = { status }

  if (status === 'collected') patch.collectedAt = new Date().toISOString()

  if (status === 'returned') patch.returnedAt = new Date().toISOString()

  return rental.fill(patch).save()
}

/** Seller logs a clean return — the deposit is released and the booking closes. */
export async function markCleanReturn(rental: Rental): Promise<Rental> {
  return rental
    .fill({
      status: 'completed',
      paymentReference: `deposit-refunded-${rental.id}`,
    })
    .save()
}

/** Seller opens a damage claim. `amount` is clamped to the deposit. */
export async function openDamageClaim(rental: Rental, claim: RentalDamageClaim): Promise<Rental> {
  const amount = Math.max(0, Math.min(Number(rental.deposit ?? 0), Math.round(claim.amount)))

  return rental
    .fill({
      status: 'damage_claimed',
      damageClaim: { ...claim, amount, openedAt: claim.openedAt || new Date().toISOString() },
    })
    .save()
}

/** Renter accepts the claim — the deducted amount is retained, booking closes. */
export async function acceptDamageClaim(rental: Rental): Promise<Rental> {
  return rental
    .fill({
      status: 'completed',
      paymentReference: `damage-resolved-${rental.id}`,
    })
    .save()
}

/** Renter disputes the claim — escalates it to an admin-mediated dispute thread. */
export async function openDamageDispute(
  rental: Rental,
  reason: string,
  renterName: string,
): Promise<Rental> {
  return Rental.transaction(async () => {
    const { dispute } = await Dispute.open({
      rentalId: rental.id,
      openedBy: 'client',
      openedById: rental.clientId,
      authorName: renterName,
      category: 'damaged-or-defective',
      body: reason,
    })

    return rental
      .fill({
        status: 'disputed',
        disputeId: dispute.id,
        damageDispute: { reason, openedAt: new Date().toISOString() },
      })
      .save()
  })
}

// ─── Rental terms ────────────────────────────────────────────────────────────
// Versioned T&C the renter accepts before a booking. Stored as a JSON setting so
// admins can re-publish without a migration; the version is stamped on the
// booking for auditability.

export interface RentalTerms {
  version: string
  content: string
  publishedAt: string
  required: { id: string; label: string }[]
}

const RENTAL_TERMS_KEY = 'rental_terms'

const DEFAULT_RENTAL_TERMS: RentalTerms = {
  version: '2026-06-26',
  publishedAt: '2026-06-26T00:00:00.000Z',
  content: `Itta rentals are a contract between you (the renter) and the
vendor who owns the item. By accepting these terms you commit to the
following:

1. RENTAL PERIOD
You pick the start and end dates at booking. Pick-up happens on the
start date (the vendor confirms the time); the item must be back in
the vendor's hands by the end of the end date.

2. DEPOSIT
A refundable deposit of {{deposit}} is charged with the rental fee.
The deposit is held — not spent — and is refunded in full within 48
hours of the vendor confirming the item came back undamaged, complete,
and on time. The rental fee itself is non-refundable.

3. DAMAGE POLICY
Visible damage (stains, tears, missing components, alterations) is
charged against your deposit. The vendor opens a damage claim with
photographs and a written reason within 48 hours of return. If the
claim is for an amount within the deposit, the matching portion is
deducted from your refund and the remainder is returned to you.

4. LATE RETURN
Every day past the end-date is charged at the item's daily rate and
deducted from the deposit first.

5. CARE
Do not alter the item (sewing, dye, perfume saturation). Do not have
the item professionally cleaned — the vendor handles cleaning between
rentals.

6. CANCELLATION
You may cancel up to 48 hours before the start date for a full refund
of the rental fee + deposit.

7. DISPUTES
If you and the vendor disagree on a damage claim, either party can
escalate to Itta within 7 days of the claim opening.

8. ACCEPTANCE
By ticking the required boxes below and confirming the booking you
accept these terms in full for this rental.`,
  required: [
    {
      id: 'damage-up-to-deposit',
      label: 'I understand my deposit covers damage up to {{deposit}}.',
    },
    { id: 'return-by-end-date', label: 'I will return the item by the end date or pay late fees.' },
    { id: 'agree-to-terms', label: 'I agree to the rental terms above.' },
  ],
}

/** The current rental terms (stored doc over the built-in default). */
export async function rentalTerms(): Promise<RentalTerms> {
  const stored = await getSetting(RENTAL_TERMS_KEY)

  if (!stored) return DEFAULT_RENTAL_TERMS
  try {
    return { ...DEFAULT_RENTAL_TERMS, ...(JSON.parse(stored) as Partial<RentalTerms>) }
  } catch {
    return DEFAULT_RENTAL_TERMS
  }
}

/** Re-publish the rental terms (admin). */
export async function setRentalTerms(terms: RentalTerms): Promise<RentalTerms> {
  await setSetting(RENTAL_TERMS_KEY, JSON.stringify(terms))

  return terms
}
