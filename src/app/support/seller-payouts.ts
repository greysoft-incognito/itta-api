import type { PayoutAccountSummary } from './tailor-payouts'
import { FEATURE_KEYS, hasFeature } from './features'
import { createTransferRecipient, initiateTransfer } from './paystack'

import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { Rental, RentalStatus } from '@app/models/Rental'
import { RequestException } from '@arkstack/common'
import { SellerPayout } from '@app/models/SellerPayout'
import { SellerProfile } from '@app/models/SellerProfile'
import { notify } from './events'
import { commissionKindForListable, netOf, providerCommissionBps } from './commission'
import { toSubunit } from './payments'

export interface SellerBalance {
  available: number
  pendingClearance: number
  lifetime: number
  currency: string
}

interface SellerRates {
  marketplace: number
  fabric: number
  rental: number
}

/** The seller's commission rates, from their plan (see support/commission.ts). */
async function sellerRates(userId: string): Promise<SellerRates> {
  return {
    marketplace: await providerCommissionBps(userId, 'seller', 'marketplace'),
    fabric: await providerCommissionBps(userId, 'seller', 'fabric'),
    rental: await providerCommissionBps(userId, 'seller', 'rental'),
  }
}

/**
 * A seller's net earning on one order: subtotal minus commission, charged per
 * line at the fabric or marketplace rate. Waived for the order when its buyer
 * holds the `reduced_fees` feature.
 */
async function netEarning(order: MarketplaceOrder, rates: SellerRates): Promise<number> {
  const subtotal = Number(order.getAttribute('subtotal') ?? 0)

  if (await hasFeature(String(order.getAttribute('buyerId')), FEATURE_KEYS.REDUCED_FEES)) {
    return subtotal
  }

  const lines = (await order.lines().getResults()).all()

  if (!lines.length) return netOf(subtotal, rates.marketplace)

  const commission = lines.reduce((sum, line) => {
    const bps = rates[commissionKindForListable(line.listableType)]

    return sum + Math.round((Number(line.lineTotal ?? 0) * bps) / 10_000)
  }, 0)

  return Math.max(0, subtotal - commission)
}

// Rental bookings whose (non-refundable) fee is earned but not yet final sit in
// pending clearance; `completed` clears into lifetime. The deposit is held money,
// not seller income, so only the rental fee counts.
const RENTAL_PENDING_STATUSES: RentalStatus[] = [
  'confirmed',
  'collected',
  'returned',
  'inspecting',
  'damage_claimed',
  'disputed',
  'overdue',
]

/**
 * A seller's rental earnings, net of the seller selling commission: the rental
 * fee (not the deposit) on each in-flight or completed booking.
 */
async function rentalEarnings(
  userId: string,
  rentalBps: number,
): Promise<{ lifetime: number; pendingClearance: number }> {
  const rentals = (
    await Rental.query()
      .where({ sellerId: userId })
      .whereIn('status', ['completed', ...RENTAL_PENDING_STATUSES])
      .get()
  ).all()

  let lifetime = 0
  let pendingClearance = 0

  for (const rental of rentals) {
    const fee = Number(rental.getAttribute('rentalFee') ?? 0)
    const net = netOf(fee, rentalBps)

    if (String(rental.getAttribute('status')) === 'completed') lifetime += net
    else pendingClearance += net
  }

  return { lifetime, pendingClearance }
}

/**
 * The seller's saved payout account (masked) for display, or null when none is on
 * file. `recipientSet` means a Paystack transfer recipient exists, so payouts can be
 * requested. Same shape as the tailor's (`PayoutAccountSummary`).
 */
export async function sellerPayoutAccountSummary(
  userId: string,
): Promise<PayoutAccountSummary | null> {
  const profile = await SellerProfile.query().where({ userId }).first()

  if (!profile) return null

  const recipientSet = Boolean(profile.paystackRecipientCode)

  if (!profile.accountNumber && !recipientSet) return null

  return {
    accountName: profile.accountName ?? null,
    accountNumberMasked: profile.accountNumber
      ? `••••${String(profile.accountNumber).slice(-4)}`
      : null,
    bankCode: profile.bankCode ?? null,
    recipientSet,
  }
}

/** A masked, human-readable summary of the seller's payout account. */
function bankSummaryOf(profile: SellerProfile): string {
  const tail = String(profile.accountNumber ?? '').slice(-4)

  return `${profile.accountName ?? 'Account'} ••••${tail}`.trim()
}

/**
 * Available-to-withdraw, pending-clearance, and lifetime earnings for a seller.
 * Delivered orders clear into `lifetime`; shipped-not-delivered sit in
 * `pendingClearance`. `available` is lifetime minus already pending/paid payouts.
 */
export async function computeSellerBalance(userId: string): Promise<SellerBalance> {
  const rates = await sellerRates(userId)
  const orders = (
    await MarketplaceOrder.query()
      .where({ sellerId: userId })
      .whereIn('status', ['shipped', 'delivered'])
      .get()
  ).all()

  let lifetime = 0
  let pendingClearance = 0

  for (const order of orders) {
    const net = await netEarning(order, rates)

    if (String(order.getAttribute('status')) === 'delivered') lifetime += net
    else pendingClearance += net
  }

  // Rental income (fee net of commission) clears alongside marketplace sales.
  const rentals = await rentalEarnings(userId, rates.rental)

  lifetime += rentals.lifetime
  pendingClearance += rentals.pendingClearance

  const payouts = (
    await SellerPayout.query()
      .where({ sellerId: userId })
      .whereIn('status', ['pending', 'paid'])
      .get()
  ).all()
  const reserved = payouts.reduce((sum, p) => sum + Number(p.getAttribute('amount') ?? 0), 0)

  return {
    available: Math.max(0, lifetime - reserved),
    pendingClearance,
    lifetime,
    currency: 'NGN',
  }
}

/**
 * Create (or update) the seller's Paystack transfer recipient from bank details
 * and persist it on their profile. Required before requesting a payout.
 */
export async function setPayoutAccount(
  userId: string,
  input: {
    bankCode: string
    accountNumber: string
    accountName: string
  },
): Promise<SellerProfile> {
  const profile = await SellerProfile.query().where({ userId }).firstOrFail()

  const recipient = await createTransferRecipient({
    name: input.accountName,
    accountNumber: input.accountNumber,
    bankCode: input.bankCode,
  })

  await profile
    .fill({
      bankCode: input.bankCode,
      accountNumber: input.accountNumber,
      accountName: input.accountName,
      paystackRecipientCode: recipient.recipientCode,
    })
    .save()

  return profile
}

/**
 * Request a payout of `amount` (whole naira) against the seller's available
 * balance, sending it to Paystack as a Transfer. The payout is recorded `pending`
 * and finalised by the transfer webhook; a synchronous provider error marks it
 * `failed` (which frees the reserved balance) and returns the failed record.
 */
export async function requestPayout(userId: string, amount: number): Promise<SellerPayout> {
  if (!(amount > 0)) throw new RequestException('Payout amount must be greater than zero', 422)

  const balance = await computeSellerBalance(userId)

  if (amount > balance.available) {
    throw new RequestException('Payout amount exceeds your available balance', 422)
  }

  const profile = await SellerProfile.query().where({ userId }).firstOrFail()

  if (!profile.paystackRecipientCode) {
    throw new RequestException('Add a payout account before requesting a payout', 422)
  }

  const payout = await new SellerPayout()
    .fill({
      sellerId: userId,
      amount,
      currency: 'NGN',
      status: 'pending',
      bankSummary: bankSummaryOf(profile),
      providerRecipientCode: profile.paystackRecipientCode,
    })
    .save()

  try {
    const transfer = await initiateTransfer({
      recipientCode: profile.paystackRecipientCode,
      amountSubunit: toSubunit(amount),
      reason: `Itta seller payout ${payout.id}`,
      reference: `payout_${payout.id}`,
    })

    const patch: Record<string, unknown> = {
      providerTransferCode: transfer.transferCode,
      providerReference: transfer.reference ?? `payout_${payout.id}`,
      providerData: transfer.raw,
    }

    // Some accounts settle synchronously; otherwise the webhook finalises it.
    if (transfer.status === 'success') {
      patch.status = 'paid'
      patch.paidAt = new Date().toISOString()
    }
    await payout.fill(patch).save()
  } catch (error) {
    await payout.fill({ status: 'failed', failureReason: (error as Error).message }).save()
  }

  return payout
}

/**
 * Finalise a payout from a Paystack `transfer.success` / `transfer.failed` /
 * `transfer.reversed` webhook, idempotently. Matches by our reference or the
 * provider transfer code. A paid payout stays paid.
 */
export async function applyTransferEvent(
  event: string,
  data: Record<string, unknown>,
): Promise<SellerPayout | null> {
  const reference = data.reference != null ? String(data.reference) : null
  const transferCode = data.transfer_code != null ? String(data.transfer_code) : null

  let payout = reference
    ? await SellerPayout.query().where({ providerReference: reference }).first()
    : null

  if (!payout && transferCode)
    payout = await SellerPayout.query().where({ providerTransferCode: transferCode }).first()

  if (!payout) return null

  if (payout.status === 'paid') return payout

  if (event === 'transfer.success') {
    await payout
      .fill({ status: 'paid', paidAt: new Date().toISOString(), providerData: data })
      .save()
    await notify({
      userId: payout.sellerId,
      recipientRole: 'seller',
      type: 'payout-paid',
      title: 'Payout sent',
      description: `Your payout of ₦${Number(payout.amount ?? 0).toLocaleString()} has been sent.`,
      dedupeKey: `payout-paid:${payout.id}`,
    })
  } else if (event === 'transfer.failed' || event === 'transfer.reversed') {
    await payout
      .fill({
        status: 'failed',
        failureReason: data.reason != null ? String(data.reason) : 'Transfer failed',
        providerData: data,
      })
      .save()
    await notify({
      userId: payout.sellerId,
      recipientRole: 'seller',
      type: 'payout-failed',
      title: 'Payout failed',
      description: 'Your payout could not be completed. The amount is back in your balance.',
      dedupeKey: `payout-failed:${payout.id}`,
    })
  }

  return payout
}
