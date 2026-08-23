import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'
import { RentalCategory, RentalItem } from './RentalItem'
import { User } from './User'

export type RentalStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'collected'
  | 'returned'
  | 'inspecting'
  | 'completed'
  | 'damage_claimed'
  | 'disputed'
  | 'overdue'
  | 'cancelled'

export interface RentalItemSnapshot {
  name: string
  swatch: string
  imageUrl?: string
  pricePerDay: number
  deposit: number
  category: RentalCategory
}

export interface RentalDamageClaim {
  amount: number
  reason: string
  photoUrls: string[]
  openedAt: string
  sellerNotes?: string
}

export interface RentalDamageDispute {
  reason: string
  openedAt: string
}

/**
 * Rental
 *
 * A renter's booking of a {@link RentalItem} for a date window. `itemSnapshot`
 * freezes the item at booking time; money fields are whole naira (MoneyCast).
 * Returns resolve through a two-sided flow: the seller logs a clean return
 * (deposit refunded) or opens a `damageClaim`, which the renter accepts
 * (→ completed) or disputes (→ disputed).
 */
export class Rental extends Model {
  protected static table = 'rentals'

  declare id: string
  declare fashionId: string
  declare itemId: string
  declare clientId: string
  declare sellerId: string
  declare itemSnapshot: RentalItemSnapshot
  declare startDate: string
  declare endDate: string
  declare rentalFee: number
  declare deposit: number
  declare total: number
  declare currency: string
  declare status: RentalStatus
  declare paymentReference?: string | null
  declare termsVersion?: string | null
  declare termsAcceptedAt?: string | null
  declare collectedAt?: string | null
  declare returnedAt?: string | null
  declare damageClaim?: RentalDamageClaim | null
  declare damageDispute?: RentalDamageDispute | null
  declare disputeId?: string | null
  /**
   * The renter's round-trip delivery charge (§8.z), covering both the
   * `rental-out` and `rental-return` runs. NOT part of `deposit` — a deposit
   * is refundable and this never is.
   */
  declare deliveryFee?: number | null
  /**
   * Where both runs deliver to, snapshotted at booking — people move, and the
   * runs must use what the renter agreed to.
   */
  declare deliveryAddressId?: string | null
  declare deliveryAddress?: Record<string, unknown> | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    fashionId: 'fashion_id',
    itemId: 'item_id',
    clientId: 'client_id',
    sellerId: 'seller_id',
    itemSnapshot: 'item_snapshot',
    startDate: 'start_date',
    endDate: 'end_date',
    rentalFee: 'rental_fee',
    paymentReference: 'payment_reference',
    termsVersion: 'terms_version',
    termsAcceptedAt: 'terms_accepted_at',
    collectedAt: 'collected_at',
    returnedAt: 'returned_at',
    damageClaim: 'damage_claim',
    damageDispute: 'damage_dispute',
    disputeId: 'dispute_id',
    deliveryFee: 'delivery_fee',
    deliveryAddressId: 'delivery_address_id',
    deliveryAddress: 'delivery_address',
  }

  protected override casts: CastMap = {
    rentalFee: MoneyCast,
    deliveryFee: MoneyCast,
    deposit: MoneyCast,
    total: MoneyCast,
    itemSnapshot: 'json',
    deliveryAddress: 'json',
    damageClaim: 'json',
    damageDispute: 'json',
  }

  item() {
    return this.belongsTo(RentalItem, 'itemId', 'id')
  }

  client() {
    return this.belongsTo(User, 'clientId', 'id')
  }

  sellerUser() {
    return this.belongsTo(User, 'sellerId', 'id')
  }
}
