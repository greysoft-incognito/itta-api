import { applyPaymentSuccess, toSubunit } from '@app/support/payments'
import {
  initializeTransaction,
  verifyTransaction,
  verifyWebhookSignature,
} from '@app/support/paystack'

import { BaseController } from '@controllers/BaseController'
import { activateSubscriptionPayment } from '@app/support/subscriptions'
import { applyRefundEvent } from '@app/support/refunds'
import { applyRentalPayment } from '@app/support/rental-payments'
import { applyTransferEvent } from '@app/support/seller-payouts'
import { applyTransferEvent as applyTailorTransferEvent } from '@app/support/tailor-payouts'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { Job } from '@app/models/Job'
import { RequestException } from '@arkstack/common'
import { SewOrderPayments } from '@app/support/sew-order-payments'
import { User } from '@app/models/User'
import { randomUUID } from 'node:crypto'

/**
 * PaymentController
 *
 * Paystack payment lifecycle for marketplace orders and sew orders (rental and
 * subscription charges settle through the same verify and webhook). For a
 * marketplace order the buyer initializes a
 * transaction (`pay`) and is redirected to Paystack; Paystack confirms back via
 * the server-to-server `webhook` (HMAC-verified) and/or the client-side
 * `verify` redirect. Both confirmation paths funnel through the idempotent
 * {@link applyPaymentSuccess}, so an order is fulfilled exactly once.
 */
export default class PaymentController extends BaseController {
  /** POST /marketplace-orders/:order/pay — buyer initializes payment. */
  async pay() {
    const userId = this.ctx.req.user!.id
    const order = await MarketplaceOrder.query().findOrFail(String(this.params.order))

    if (order.buyerId !== userId) throw new RequestException('You cannot pay for this order', 403)

    if (order.status !== 'pending_payment')
      throw new RequestException('This order is not awaiting payment', 422)

    const buyer = await User.query().findOrFail(userId)
    const reference = `itta_${order.id}_${randomUUID().slice(0, 8)}`

    const init = await initializeTransaction({
      email: buyer.email,
      amountSubunit: toSubunit(order.total),
      reference,
      currency: order.currency,
      metadata: { orderId: order.id, buyerId: userId },
    })

    await new PaymentTransaction()
      .fill({
        orderId: order.id,
        provider: 'paystack',
        reference,
        status: 'pending',
        amount: order.total,
        currency: order.currency,
        authorizationUrl: init.authorizationUrl,
      })
      .save()

    await order.fill({ paymentReference: reference }).save()

    return {
      status: 'success',
      message: 'Payment initialized',
      code: 201,
      data: { reference, authorizationUrl: init.authorizationUrl, accessCode: init.accessCode },
    }
  }

  /** POST /orders/:job/pay — the client starts paying for an accepted sew order. */
  async payOrder() {
    const order = await Job.query().findOrFail(String(this.params.job))
    const init = await SewOrderPayments.initialize(this.ctx.req.user!.id, order)

    return { status: 'success', message: 'Payment initialized', code: 201, data: init }
  }

  /** GET /payments/:reference/verify — client redirect confirmation. */
  async verify() {
    const reference = String(this.params.reference)
    const result = await verifyTransaction(reference)

    if (SewOrderPayments.isReference(reference)) {
      const order =
        result.status === 'success' ? await SewOrderPayments.settle(reference, result) : null
      const paid = order?.status === 'active'

      return {
        status: 'success',
        message: paid ? 'Payment verified' : 'Payment not completed',
        code: 200,
        data: { paid, orderStatus: order?.status ?? null, providerStatus: result.status },
      }
    }

    // Rental bookings settle on their own status, not an order.
    if (reference.startsWith('rent_')) {
      const rental = result.status === 'success' ? await applyRentalPayment(reference) : null

      return {
        status: 'success',
        message: rental?.status === 'confirmed' ? 'Payment verified' : 'Payment not completed',
        code: 200,
        data: {
          paid: rental?.status === 'confirmed',
          rentalStatus: rental?.status ?? null,
          providerStatus: result.status,
        },
      }
    }

    const order =
      result.status === 'success' ? await applyPaymentSuccess(reference, result.raw) : null

    return {
      status: 'success',
      message: order ? 'Payment verified' : 'Payment not completed',
      code: 200,
      data: {
        paid: order?.status === 'paid',
        orderStatus: order?.status ?? null,
        providerStatus: result.status,
      },
    }
  }

  /** POST /webhooks/paystack — Paystack server-to-server confirmation (public). */
  async webhook() {
    const signature = this.ctx.req.headers['x-paystack-signature'] as string | undefined
    const raw =
      (this.ctx.req as { rawBody?: Buffer }).rawBody?.toString('utf8') ?? JSON.stringify(this.body)

    if (!verifyWebhookSignature(raw, signature)) {
      throw new RequestException('Invalid signature', 401)
    }

    const event = this.body as {
      event?: string
      data?: {
        reference?: string
        transaction_reference?: string
        status?: string
        amount?: number
        currency?: string
      }
    }

    if (event.event === 'charge.success' && event.data?.reference) {
      // One charge.success stream funds sew order, marketplace order, rental
      // and subscription payments. The `sew_` and `rent_` references route sew
      // orders and rentals; everything else tries the marketplace order path,
      // then falls through to subscriptions.
      if (SewOrderPayments.isReference(event.data.reference)) {
        await SewOrderPayments.settle(event.data.reference, {
          amountSubunit: event.data.amount,
          currency: event.data.currency,
        })
      } else if (event.data.reference.startsWith('rent_')) {
        await applyRentalPayment(event.data.reference)
      } else {
        const order = await applyPaymentSuccess(
          event.data.reference,
          event.data as Record<string, unknown>,
        )

        if (!order)
          await activateSubscriptionPayment(event.data.reference, {
            providerData: event.data as Record<string, unknown>,
          })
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

        if (!handled)
          await applyTailorTransferEvent(event.event, event.data as Record<string, unknown>)
      }
    }

    return this.ctx.res.status(200).json({ status: 'success', message: 'Webhook received' })
  }
}
