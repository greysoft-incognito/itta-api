import { RequestException, config } from '@arkstack/common'

import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { User } from '@app/models/User'
import { initializeTransaction } from './paystack'
import { notify } from './events'
import { orderParticipantUserIds } from './order-participants'
import { randomUUID } from 'node:crypto'
import { toSubunit } from './payments'

const HOUR_MS = 60 * 60 * 1000
const EXPIRY_BATCH = 200

/** Reference prefix that routes a Paystack charge to a sew order. */
export const SEW_ORDER_REFERENCE_PREFIX = 'sew_'

export interface SewOrderPaymentInit {
  reference: string
  authorizationUrl: string
  accessCode: string
  amount: number
}

/** The charge Paystack reports, checked against what the order expects. */
export interface ReportedCharge {
  amountSubunit?: number | null
  currency?: string | null
}

/**
 * SewOrderPayments
 *
 * Takes a sew order from `pending_payment` to `active`: initializes the client's
 * Paystack charge for the order's amount due, settles it from the verify call or
 * the charge webhook, and cancels orders left unpaid past the payment window.
 */
export class SewOrderPayments {
  static isReference(reference: string): boolean {
    return reference.startsWith(SEW_ORDER_REFERENCE_PREFIX)
  }

  /**
   * Start a checkout for the order. Each attempt gets a fresh reference, so a
   * client who closed the popup can simply pay again.
   */
  static async initialize(userId: string, order: Job): Promise<SewOrderPaymentInit> {
    const { clientUserId } = await orderParticipantUserIds(order)

    if (clientUserId !== userId) throw new RequestException('You cannot pay for this order', 403)

    if (order.status !== 'pending_payment')
      throw new RequestException('This order is not awaiting payment', 422)

    const amount = order.amountDue()

    if (amount <= 0) throw new RequestException('This order has no price to pay yet', 422)

    const client = await User.query().findOrFail(userId)
    const reference = `${SEW_ORDER_REFERENCE_PREFIX}${order.id}_${randomUUID().slice(0, 8)}`

    const init = await initializeTransaction({
      email: client.email,
      amountSubunit: toSubunit(amount),
      reference,
      currency: 'NGN',
      metadata: { orderId: order.id, clientId: userId, kind: 'sew-order' },
    })

    await order.fill({ paymentReference: reference }).save()

    return {
      reference,
      authorizationUrl: init.authorizationUrl,
      accessCode: init.accessCode,
      amount,
    }
  }

  /**
   * Activate the order paid by `reference`, idempotently: only a
   * `pending_payment` order moves, so a replayed webhook or a verify racing it
   * is a no-op. A charge for a different amount or currency is not accepted.
   * Returns the order, or null when the reference is not a sew order's.
   */
  static async settle(reference: string, charge: ReportedCharge = {}): Promise<Job | null> {
    const order = await Job.query().where({ paymentReference: reference }).first()

    if (!order) return null

    if (order.status !== 'pending_payment') return order

    if (!this.matches(order, charge)) return order

    const paidAt = new Date()

    await order.fill({ status: 'active', paidAt, ...this.reanchoredDates(order, paidAt) }).save()
    await this.notifyPaid(order)

    return order
  }

  /** Cancel sew orders still unpaid after the payment window, in bounded batches. */
  static async expireUnpaid(now: number = Date.now()): Promise<number> {
    const hours = Number(config('charge.sewOrder.paymentWindowHours', 72))
    const cutoff = new Date(now - hours * HOUR_MS)
    let expired = 0

    await Job.query()
      .where({ status: 'pending_payment' })
      .where('createdAt', '<', cutoff)
      .chunkById(EXPIRY_BATCH, async (orders) => {
        for (const order of orders.all()) {
          await order.fill({ status: 'cancelled' }).save()
          await this.notifyExpired(order)
          expired += 1
        }
      })

    return expired
  }

  private static matches(order: Job, charge: ReportedCharge): boolean {
    if (charge.amountSubunit != null && charge.amountSubunit !== toSubunit(order.amountDue()))
      return false

    return !charge.currency || charge.currency === 'NGN'
  }

  /** The tailor's clock starts at payment, so every scheduled date moves by the wait. */
  private static reanchoredDates(order: Job, paidAt: Date): Record<string, string> {
    if (!order.startDate) return {}

    const shift = paidAt.getTime() - new Date(order.startDate).getTime()
    const moved: Record<string, string> = { startDate: paidAt.toISOString() }

    for (const key of [
      'dueDate',
      'promisedDate',
      'originalPromisedDate',
      'hardStopDate',
    ] as const) {
      const value = order[key]

      if (value) moved[key] = new Date(new Date(value).getTime() + shift).toISOString()
    }

    return moved
  }

  private static async notifyPaid(order: Job): Promise<void> {
    const { clientUserId, providerUserId } = await orderParticipantUserIds(order)

    if (clientUserId) {
      const request = await DirectSewRequest.query().where({ orderId: order.id }).first()
      const nextStep =
        request?.fabricHandling === 'market-purchase'
          ? 'Buy the fabric next so your tailor can start.'
          : 'Your tailor can start.'

      await notify({
        userId: clientUserId,
        recipientRole: 'client',
        type: 'ORDER_PAID',
        title: 'Payment received',
        description: `Your payment for "${order.title}" is secured. ${nextStep}`,
        meta: { orderId: order.id, side: 'client' },
        dedupeKey: `order-paid:${order.id}`,
      })
    }

    if (providerUserId) {
      await notify({
        userId: providerUserId,
        recipientRole: 'tailor',
        type: 'ORDER_PAID',
        title: 'Client paid, start sewing',
        description: `"${order.title}" is paid and ready to start.`,
        meta: { orderId: order.id, side: 'provider' },
        dedupeKey: `order-paid-provider:${order.id}`,
      })
    }
  }

  private static async notifyExpired(order: Job): Promise<void> {
    const { clientUserId, providerUserId } = await orderParticipantUserIds(order)
    const recipients = [
      { userId: clientUserId, role: 'client', side: 'client' },
      { userId: providerUserId, role: 'tailor', side: 'provider' },
    ]

    for (const { userId, role, side } of recipients) {
      if (!userId) continue

      await notify({
        userId,
        recipientRole: role,
        type: 'ORDER_CANCELLED',
        title: 'Order cancelled',
        description: `"${order.title}" was cancelled because it was not paid in time.`,
        meta: { orderId: order.id, side, reason: 'unpaid' },
        dedupeKey: `order-expired:${order.id}:${role}`,
      })
    }
  }
}
