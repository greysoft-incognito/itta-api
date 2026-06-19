import { BaseController } from '@controllers/BaseController'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { Refund } from '@app/models/Refund'
import MarketplaceOrderCollection from '../../resources/MarketplaceOrderCollection'
import MarketplaceOrderResource from '../../resources/MarketplaceOrderResource'
import { RequestException } from '@arkstack/common'
import { awardGamification } from '@app/support/gamification/award'
import { notify } from '@app/support/events'
import { perPage } from '@arkstack/common'

/**
 * MarketplaceOrderController
 *
 * Order views and fulfilment for both sides of a marketplace order: the buyer
 * lists and inspects their purchases (`mine`/`show`); the seller lists their
 * sales (`sales`) and advances fulfilment (`ship`/`deliver`). Each transition
 * is validated against the current status and notifies the buyer.
 */
export default class MarketplaceOrderController extends BaseController {
    /** GET /me/orders — the buyer's orders, newest first, optionally by status. */
    async mine () {
        const query = MarketplaceOrder.query()
            .with(['lines'])
            .where({ buyerId: this.userId() })
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new MarketplaceOrderCollection(await query.paginate(perPage(this.query)))
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /me/orders/:order — a single order the buyer owns. */
    async show () {
        const order = await this.buyerOrder()

        // Attach the latest refund (if any) so the buyer sees its money-movement state.
        const refund = await Refund.query().where({ orderId: order.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).first()
        order.setAttribute('refundStatus', refund?.status ?? null)
        order.setAttribute('refundedAmount', refund ? Number(refund.amount ?? 0) : null)

        return new MarketplaceOrderResource(order)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /me/sales — the seller's incoming orders, newest first, optionally by status. */
    async sales () {
        const query = MarketplaceOrder.query()
            .with(['lines'])
            .where({ sellerId: this.userId() })
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new MarketplaceOrderCollection(await query.paginate(perPage(this.query)))
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** PATCH /me/sales/:order/ship — seller marks a paid order shipped. */
    async ship () {
        const order = await this.sellerOrder()
        if (order.status !== 'paid') throw new RequestException('Only a paid order can be shipped', 422)

        await order.fill({ status: 'shipped', fulfilmentStatus: 'shipped', shippedAt: new Date().toISOString() }).save()
        await this.notifyBuyer(order, 'order-shipped', 'Order shipped', 'Your order is on its way.')

        return this.respond(order, 'Order marked as shipped')
    }

    /** PATCH /me/sales/:order/deliver — seller marks a shipped order delivered. */
    async deliver () {
        const order = await this.sellerOrder()
        if (order.status !== 'shipped') throw new RequestException('Only a shipped order can be delivered', 422)

        await order.fill({ status: 'delivered', fulfilmentStatus: 'delivered', deliveredAt: new Date().toISOString() }).save()
        await this.notifyBuyer(order, 'order-delivered', 'Order delivered', 'Your order has been delivered.')
        await awardGamification(order.sellerId, { type: 'order-completed', key: `order-completed:${order.id}`, meta: { onTime: true } })

        return this.respond(order, 'Order marked as delivered')
    }

    private async buyerOrder (): Promise<MarketplaceOrder> {
        const order = await MarketplaceOrder.query().with(['lines']).findOrFail(String(this.params.order))
        if (order.buyerId !== this.userId()) throw new RequestException('Order not found', 404)

        return order
    }

    private async sellerOrder (): Promise<MarketplaceOrder> {
        const order = await MarketplaceOrder.query().findOrFail(String(this.params.order))
        if (order.sellerId !== this.userId()) throw new RequestException('Order not found', 404)

        return order
    }

    private async notifyBuyer (order: MarketplaceOrder, type: string, title: string, description: string): Promise<void> {
        await notify({
            userId: order.buyerId,
            type,
            title,
            description,
            actionLink: `/orders/${order.id}`,
            meta: { orderId: order.id, contextType: 'order', contextId: order.id },
            dedupeKey: `${type}:${order.id}`,
        })
    }

    private async respond (order: MarketplaceOrder, message: string) {
        await order.load('lines')

        return new MarketplaceOrderResource(order).additional({ status: 'success', message, code: 200 })
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
