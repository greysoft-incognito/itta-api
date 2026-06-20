import { BaseController } from '@controllers/BaseController'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { Refund } from '@app/models/Refund'
import RefundCollection from 'src/app/http/resources/RefundCollection'
import RefundResource from 'src/app/http/resources/RefundResource'
import { issueRefund } from '@app/support/refunds'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/RefundController
 *
 * Admin-side refunds for marketplace payments: issue a (full or partial) refund,
 * list refunds, and a reconciliation report of payments vs refunds. Issuance and
 * webhook finalisation live in `support/refunds.ts`. Admin-gated in
 * `routes/admin.ts`.
 */
export default class AdminRefundController extends BaseController {
    /** Issue a refund against a paid order (full unless `amount` is given). */
    async issue () {
        const data = await this.validate({
            amount: ['nullable', 'integer', 'min:1'],
            reason: ['nullable', 'string', 'max:2000'],
        })

        const refund = await issueRefund(String(this.params.order), {
            amount: data.amount ?? null,
            reason: data.reason ?? null,
            adminId: this.ctx.req.user!.id,
        })
        await recordAdminAction(this.ctx, {
            action: 'refund.issue', targetType: 'MarketplaceOrder', targetId: String(this.params.order),
            meta: { refundId: refund.id, amount: Number(refund.amount ?? 0), status: refund.status },
        })

        return new RefundResource(refund).additional({ status: 'success', message: 'Refund issued', code: 201 })
            .response().setStatusCode(201)
    }

    /** Every refund, newest first, optionally filtered by status. */
    async index () {
        const query = Refund.query()
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new RefundCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** A single refund with a summary of the order it's against, for the detail surface. */
    async show () {
        const refund = await Refund.query().findOrFail(String(this.params.refund))
        const order = await MarketplaceOrder.query().with(['lines']).find(refund.orderId)
        if (order) refund.setAttribute('order', order)

        return new RefundResource(refund).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /**
     * Reconciliation: settled payments vs refunds, the net, and any discrepancies
     * (orders flipped to `refunded` whose refund hasn't processed yet).
     */
    async reconciliation () {
        const [paidTotal, paidCount, refundedTotal, processedCount, pendingCount, failedCount] = await Promise.all([
            PaymentTransaction.query().where({ status: 'success' }).sum('amount').then(Number),
            PaymentTransaction.query().where({ status: 'success' }).count().then(Number),
            Refund.query().where({ status: 'processed' }).sum('amount').then(Number),
            Refund.query().where({ status: 'processed' }).count().then(Number),
            Refund.query().where({ status: 'pending' }).count().then(Number),
            Refund.query().where({ status: 'failed' }).count().then(Number),
        ])

        // Orders marked refunded whose money hasn't actually moved yet.
        const unsettled = (await Refund.query().whereIn('status', ['pending', 'failed'])
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).get()).all()

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                payments: { count: paidCount, total: paidTotal },
                refunds: { processed: processedCount, processedTotal: refundedTotal, pending: pendingCount, failed: failedCount },
                net: paidTotal - refundedTotal,
                discrepancies: unsettled.map(refund => ({
                    refundId: refund.id,
                    orderId: refund.orderId,
                    amount: Number(refund.amount ?? 0),
                    status: refund.status,
                })),
            },
        }
    }
}
