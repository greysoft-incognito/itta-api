import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { Refund } from '@app/models/Refund'
import { RequestException } from '@arkstack/common'
import { notify } from './events'
import { refundTransaction } from './paystack'
import { toSubunit } from './payments'

/** Order states a paid order can still be refunded from. */
const REFUNDABLE = ['paid', 'fulfilling', 'shipped', 'delivered']

interface IssueRefundInput {
    amount?: number | null
    reason?: string | null
    adminId: string
}

/**
 * Issue a refund against a settled marketplace order, idempotently. Calls
 * Paystack, records a {@link Refund}, and flips the order to `refunded`. A second
 * call while a non-failed refund exists returns that refund instead of double-
 * refunding. The money-movement status is finalised by {@link applyRefundEvent}.
 */
export async function issueRefund (orderId: string, input: IssueRefundInput): Promise<Refund> {
    const order = await MarketplaceOrder.query().find(orderId)
    if (!order) throw new RequestException('Order not found', 404)

    // Idempotency: one live refund per order — return it before the status guard
    // (a refunded order is no longer "refundable", but a retry must still succeed).
    const existing = await Refund.query().where({ orderId }).whereIn('status', ['pending', 'processed']).first()
    if (existing) return existing

    if (!REFUNDABLE.includes(order.status)) {
        throw new RequestException(`A ${order.status} order cannot be refunded`, 422)
    }

    const transaction = await PaymentTransaction.query().where({ orderId, status: 'success' }).first()
    if (!transaction) throw new RequestException('No settled payment to refund', 422)

    const amount = input.amount == null ? Number(order.total) : Math.trunc(Number(input.amount))
    if (!(amount > 0) || amount > Number(order.total)) {
        throw new RequestException('Refund amount must be between 1 and the order total', 422)
    }

    const result = await refundTransaction(transaction.reference, toSubunit(amount))
    const status = result.status === 'processed' || result.status === 'success' ? 'processed' : 'pending'

    const refund = await MarketplaceOrder.transaction(async () => {
        const created = await new Refund().fill({
            orderId: order.id,
            paymentTransactionId: transaction.id,
            initiatedById: input.adminId,
            amount,
            currency: order.currency,
            reason: input.reason ?? null,
            status,
            providerReference: result.refundReference,
            providerData: result.raw,
        }).save()
        await order.fill({ status: 'refunded' }).save()

        return created
    })

    await notify({
        userId: order.buyerId,
        type: 'order-refund',
        title: 'Refund issued',
        description: `A refund of ₦${amount.toLocaleString()} is on its way to you.`,
        actionLink: `/orders/${order.id}`,
        meta: { orderId: order.id },
        dedupeKey: `refund:${refund.id}`,
    })

    return refund
}

/**
 * Finalise a refund from a Paystack `refund.processed` / `refund.failed` webhook,
 * idempotently. A processed refund stays processed; a failed one reverts the
 * order to `paid` so it isn't left falsely marked refunded.
 */
export async function applyRefundEvent (
    event: string,
    data: { transaction_reference?: string, status?: string },
): Promise<void> {
    const reference = data.transaction_reference
    if (!reference) return

    const transaction = await PaymentTransaction.query().where({ reference }).first()
    if (!transaction) return

    const refund = await Refund.query()
        .where({ paymentTransactionId: transaction.id })
        .whereIn('status', ['pending'])
        .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
        .first()
    if (!refund) return // nothing pending — already finalised (idempotent)

    const failed = event === 'refund.failed' || data.status === 'failed'

    await MarketplaceOrder.transaction(async () => {
        await refund.fill({ status: failed ? 'failed' : 'processed' }).save()
        if (failed) {
            const order = await MarketplaceOrder.query().find(refund.orderId)
            // Only revert if still marked refunded (don't clobber a later state).
            if (order && order.status === 'refunded') await order.fill({ status: 'paid' }).save()
        }
    })
}
