import { notify, recordActivity } from './events'

import { ArkormCollection } from 'arkormx'
import { MarketListing } from '@app/models/MarketListing'
import { OrderLine } from '@app/models/OrderLine'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { awardGamification } from './gamification/award'
import { convertReferral } from './referrals'
import { recordSale } from './checkout'

/** Stored money is whole naira; Paystack settles in kobo. */
export const NGN_SUBUNIT = 100

export function toSubunit (amount: number): number {
    return Math.round(Number(amount ?? 0) * NGN_SUBUNIT)
}

/**
 * Apply a confirmed payment to its order, idempotently. The transaction's
 * pending→success transition is the guard: a replayed webhook (or a verify call
 * racing the webhook) finds the transaction already `success` and no-ops, so an
 * order is never paid, stock-decremented, or notified twice.
 *
 * Returns the order when the reference is known, else null.
 */
export async function applyPaymentSuccess (
    reference: string,
    providerData?: Record<string, unknown> | null,
): Promise<MarketplaceOrder | null> {
    const transaction = await PaymentTransaction.query().where({ reference }).first()
    if (!transaction) return null

    const order = await MarketplaceOrder.query().find(transaction.orderId)
    if (!order) return null

    // Already settled — return the order without re-fulfilling.
    if (transaction.status === 'success') return order

    await MarketplaceOrder.transaction(async () => {
        await transaction.fill({ status: 'success', providerData: providerData ?? null }).save()
        await order.fill({
            status: 'paid',
            paymentReference: reference,
            paidAt: new Date().toISOString(),
            fulfilmentStatus: 'processing',
        }).save()

        const lines = (await order.lines().get() as ArkormCollection<OrderLine>).all()
        for (const line of lines) {
            if (!line.marketListingId) continue
            const listing = await MarketListing.query().find(line.marketListingId)
            if (listing) await recordSale(listing, Number(line.quantity ?? 1))
        }
    })

    await emitPaymentEvents(order)
    await awardGamification(order.buyerId, { type: 'order-placed', key: `order-placed:${order.id}` })
    // A buyer's first paid order converts any pending referral that brought them in.
    await convertReferral(order.buyerId)

    return order
}

/** Notify buyer and seller and log an activity once the order is paid. */
async function emitPaymentEvents (order: MarketplaceOrder): Promise<void> {
    const meta = { orderId: order.id, contextType: 'order', contextId: order.id }

    await notify({
        userId: order.buyerId,
        recipientRole: 'client',
        type: 'order-paid',
        title: 'Payment confirmed',
        description: 'Your order has been paid and sent to the seller.',
        actionLink: `/orders/${order.id}`,
        meta,
        dedupeKey: `order-paid:${order.id}`,
    })

    await notify({
        userId: order.sellerId,
        recipientRole: 'seller',
        type: 'order-new',
        title: 'New paid order',
        description: 'You have a new order ready to fulfil.',
        actionLink: `/orders/${order.id}`,
        meta,
        dedupeKey: `order-new:${order.id}`,
    })

    await recordActivity({
        userId: order.sellerId,
        type: 'order-accepted',
        title: 'New paid order',
        meta,
        dedupeKey: `order-paid:${order.id}`,
    })
}
