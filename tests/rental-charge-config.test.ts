// Boots the database adapter (and the config registry) for direct model use.
import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { Rental } from 'src/app/models/Rental'
import { RentalItem } from 'src/app/models/RentalItem'
import { User } from 'src/app/models/User'
import { Hash } from '@arkstack/common'
import { bookRental } from 'src/app/support/rentals'
import { config } from '@arkstack/common'
import { randomUUID } from 'node:crypto'

void app

// `config` is read directly at the call site (no wrapper to stub), and an ESM
// namespace is not configurable — so the branch is driven by mocking the module
// itself, with a hoisted switch so only the one test that needs it flips.
const charge = vi.hoisted(() => ({ point: null as string | null }))

vi.mock('@arkstack/common', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@arkstack/common')>()

  return {
    ...actual,
    config: (key: string, fallback?: unknown) =>
      key === 'charge.rental.deliveryFee' && charge.point
        ? charge.point
        : (actual.config as (k: string, f?: unknown) => unknown)(key, fallback),
  }
})

const userIds: string[] = []
const itemIds: string[] = []
const rentalIds: string[] = []

async function seller() {
  const user = await new User()
    .fill({
      firstName: 'Rent',
      lastName: `Owner ${randomUUID().slice(0, 8)}`,
      email: `rentowner-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'seller',
    })
    .save()

  userIds.push(user.id)

  return user
}

async function item(sellerId: string) {
  const record = await new RentalItem()
    .fill({
      sellerId,
      fashionId: `ITT-RNT-${randomUUID().slice(0, 8).toUpperCase()}`,
      sellerName: 'Rent Owner',
      name: `Lace gown ${randomUUID().slice(0, 6)}`,
      description: 'A lace gown for hire.',
      category: 'gown',
      pricePerDay: 5_000,
      deposit: 25_000,
      minDays: 1,
      maxDays: 30,
      published: true,
      swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
    })
    .save()

  itemIds.push(record.id)

  return record
}

async function book(clientId: string, itemId: string, deliveryFee: number | null) {
  const rental = await bookRental(clientId, {
    itemId,
    startDate: '2027-01-10',
    endDate: '2027-01-12',
    deliveryFee,
  })

  rentalIds.push(rental.id)

  return rental
}

describe('Rental delivery-fee charge point (config/charge.ts)', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    charge.point = null
    for (const id of rentalIds) await Rental.query().where({ id }).delete()
    for (const id of itemIds) await RentalItem.query().where({ id }).delete()
    for (const id of userIds) await User.query().where({ id }).delete()
    rentalIds.length = itemIds.length = userIds.length = 0
  })

  it('defaults to charging the delivery fee at booking, alongside the deposit', () => {
    expect(config('charge.rental.deliveryFee', 'booking')).toBe('booking')
  })

  it('adds the delivery fee to the upfront total by default', async () => {
    const owner = await seller()
    const piece = await item(owner.id)
    const renter = await seller()

    const rental = await book(renter.id, piece.id, 3_450)

    // 10th-12th inclusive = 3 days x 5,000 = 15,000 fee, 25,000 deposit,
    // 3,450 round-trip delivery.
    expect(rental.rentalFee).toBe(15_000)
    expect(rental.deposit).toBe(25_000)
    expect(rental.deliveryFee).toBe(3_450)
    expect(rental.total).toBe(43_450)

    // The deposit is refundable and the delivery fee is not, so the fee must
    // never be folded into the deposit.
    expect(rental.deposit).toBe(25_000)
  })

  it('holds the fee off the upfront total when charging at collection', async () => {
    charge.point = 'collection'

    const owner = await seller()
    const piece = await item(owner.id)
    const renter = await seller()

    const rental = await book(renter.id, piece.id, 3_450)

    // Still recorded — the amount owed is known from the moment the renter
    // agreed to it — but not collected in this charge.
    expect(rental.deliveryFee).toBe(3_450)
    expect(rental.total).toBe(40_000)
  })

  it('books normally when no delivery is quoted', async () => {
    const owner = await seller()
    const piece = await item(owner.id)
    const renter = await seller()

    const rental = await book(renter.id, piece.id, null)

    expect(rental.deliveryFee).toBeNull()
    expect(rental.total).toBe(40_000)
  })
})
