import { applyPaymentSuccess, toSubunit } from '@app/support/payments'
import { initializeTransaction, verifyTransaction, verifyWebhookSignature } from '@app/support/paystack'

import { BaseController } from '@controllers/BaseController'
import { activateSubscriptionPayment } from '@app/support/subscriptions'
import { applyRefundEvent } from '@app/support/refunds'
import { applyRentalPayment } from '@app/support/rental-payments'
import { applyTransferEvent } from '@app/support/seller-payouts'
import { applyTransferEvent as applyTailorTransferEvent } from '@app/support/tailor-payouts'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { randomUUID } from 'node:crypto'

/**
 * PaymentController
 *
 * Paystack payment lifecycle for a marketplace order: the buyer initializes a
 * transaction (`pay`) and is redirected to Paystack; Paystack confirms back via
 * the server-to-server `webhook` (HMAC-verified) and/or the client-side
 * `verify` redirect. Both confirmation paths funnel through the idempotent
 * {@link applyPaymentSuccess}, so an order is fulfilled exactly once.
 */
export default class PaymentController extends BaseController {
    /** POST /marketplace-orders/:order/pay — buyer initializes payment. */
    async pay () {
        const userId = this.ctx.req.user!.id
        const order = await MarketplaceOrder.query().findOrFail(String(this.params.order))

        if (order.buyerId !== userId) throw new RequestException('You cannot pay for this order', 403)
        if (order.status !== 'pending_payment') throw new RequestException('This order is not awaiting payment', 422)

        const buyer = await User.query().findOrFail(userId)
        const reference = `itta_${order.id}_${randomUUID().slice(0, 8)}`

        const init = await initializeTransaction({
            email: buyer.email,
            amountSubunit: toSubunit(order.total),
            reference,
            currency: order.currency,
            metadata: { orderId: order.id, buyerId: userId },
        })

        await new PaymentTransaction().fill({
            orderId: order.id,
            provider: 'paystack',
            reference,
            status: 'pending',
            amount: order.total,
            currency: order.currency,
            authorizationUrl: init.authorizationUrl,
        }).save()

        await order.fill({ paymentReference: reference }).save()

        return {
            status: 'success',
            message: 'Payment initialized',
            code: 201,
            data: { reference, authorizationUrl: init.authorizationUrl, accessCode: init.accessCode },
        }
    }

    /** GET /payments/:reference/verify — client redirect confirmation. */
    async verify () {
        const reference = String(this.params.reference)
        const result = await verifyTransaction(reference)

        // Rental bookings settle on their own status, not an order.
        if (reference.startsWith('rent_')) {
            const rental = result.status === 'success' ? await applyRentalPayment(reference) : null

            return {
                status: 'success',
                message: rental?.status === 'confirmed' ? 'Payment verified' : 'Payment not completed',
                code: 200,
                data: { paid: rental?.status === 'confirmed', rentalStatus: rental?.status ?? null, providerStatus: result.status },
            }
        }

        const order = result.status === 'success'
            ? await applyPaymentSuccess(reference, result.raw)
            : null

        return {
            status: 'success',
            message: order ? 'Payment verified' : 'Payment not completed',
            code: 200,
            data: { paid: order?.status === 'paid', orderStatus: order?.status ?? null, providerStatus: result.status },
        }
    }

    /** POST /webhooks/paystack — Paystack server-to-server confirmation (public). */
    async webhook () {
        const signature = this.ctx.req.headers['x-paystack-signature'] as string | undefined
        const raw = (this.ctx.req as { rawBody?: Buffer }).rawBody?.toString('utf8') ?? JSON.stringify(this.body)

        if (!verifyWebhookSignature(raw, signature)) {
            throw new RequestException('Invalid signature', 401)
        }

        const event = this.body as {
            event?: string
            data?: { reference?: string, transaction_reference?: string, status?: string }
        }
        if (event.event === 'charge.success' && event.data?.reference) {
            // One charge.success stream funds order, rental and subscription
            // payments. The `rent_` reference routes rental bookings; everything
            // else tries the order path, then falls through to subscriptions.
            if (event.data.reference.startsWith('rent_')) {
                await applyRentalPayment(event.data.reference)
            } else {
                const order = await applyPaymentSuccess(event.data.reference, event.data as Record<string, unknown>)
                if (!order) await activateSubscriptionPayment(event.data.reference, { providerData: event.data as Record<string, unknown> })
            }
        } else if (event.event?.startsWith('refund.') && event.data) {
            await applyRefundEvent(event.event, event.data)
        } else if (event.event?.startsWith('transfer.') && event.data) {
            // One transfer.* stream settles both seller and tailor payouts. The
            // `tpayout_` reference routes tailor payouts; everything else tries the
            // seller path first and falls through to tailor on a miss.
            const ref = String((event.data as { reference?: string }).reference ?? '')
            if (ref.startsWith('tpayout_')) {
                await applyTailorTransferEvent(event.event, event.data as Record<string, unknown>)
            } else {
                const handled = await applyTransferEvent(event.event, event.data as Record<string, unknown>)
                if (!handled) await applyTailorTransferEvent(event.event, event.data as Record<string, unknown>)
            }
        }

        return this.ctx.res.status(200).json({ status: 'success', message: 'Webhook received' })
    }
}
