import { BaseController } from '@controllers/BaseController'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import MarketplaceOrderCollection from '../../resources/MarketplaceOrderCollection'
import MarketplaceOrderResource from '../../resources/MarketplaceOrderResource'
import type { MarketplaceOrderStatus } from '@app/models/MarketplaceOrder'
import { Refund } from '@app/models/Refund'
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
  async mine() {
    const query = MarketplaceOrder.query()
      .with(['lines'])
      .where({ buyerId: this.userId() })
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    return new MarketplaceOrderCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/orders/:order — a single order the buyer owns. */
  async show() {
    const order = await this.buyerOrder()

    // Attach the latest refund (if any) so the buyer sees its money-movement state.
    const refund = await Refund.query()
      .where({ orderId: order.id })
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .first()

    order.setAttribute('refundStatus', refund?.status ?? null)
    order.setAttribute('refundedAmount', refund ? Number(refund.amount ?? 0) : null)

    return new MarketplaceOrderResource(order).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** PATCH /me/orders/:order/cancel — the buyer drops an order they haven't paid for. */
  async cancel() {
    const order = await this.buyerOrder()

    if (order.status !== 'pending_payment') {
      throw new RequestException('Only an unpaid order can be cancelled', 422)
    }

    await order.fill({ status: 'cancelled', fulfilmentStatus: 'cancelled' }).save()

    return this.respond(order, 'Order cancelled')
  }

  /**
   * GET /me/sales and /me/seller/orders — the seller's incoming orders, newest
   * first. `status=open` returns the still-actionable set (paid + fulfilling).
   */
  async sales() {
    const status = this.query.status ? String(this.query.status) : null
    const query = MarketplaceOrder.query()
      .with(['lines'])
      .where({ sellerId: this.userId() })
      .when(status === 'open', (q) => q.whereIn('status', ['paid', 'fulfilling']))
      .when(status && status !== 'open', (q) => q.where({ status: status as string }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    return new MarketplaceOrderCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/seller/orders/:order — a single order the seller is fulfilling. */
  async sellerOrderShow() {
    const order = await this.sellerOrder()

    await order.load('lines')

    return new MarketplaceOrderResource(order).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * PATCH /me/seller/orders/:order/status — advance fulfilment along the
   * paid → fulfilling → shipped → delivered path (or cancel before shipment),
   * optionally recording a tracking number. Each transition notifies the buyer.
   * Cancelling a paid order does not itself refund — that stays with the refund
   * flow (admin / Phase 14D) so money movement is audited in one place.
   */
  async advanceStatus() {
    const order = await this.sellerOrder()
    const data = await this.validate({
      status: ['required', 'in:fulfilling,shipped,delivered,cancelled'],
      trackingNumber: ['nullable', 'string'],
    })
    const next = data.status as 'fulfilling' | 'shipped' | 'delivered' | 'cancelled'

    const allowedFrom: Record<typeof next, MarketplaceOrderStatus[]> = {
      fulfilling: ['paid'],
      shipped: ['paid', 'fulfilling'],
      delivered: ['shipped'],
      cancelled: ['paid', 'fulfilling'],
    }

    if (!allowedFrom[next].includes(order.status)) {
      throw new RequestException(`Cannot mark "${next}" from "${order.status}"`, 422)
    }

    const patch: Record<string, unknown> = { status: next, fulfilmentStatus: next }

    if (data.trackingNumber) patch.trackingNumber = data.trackingNumber

    if (next === 'shipped') patch.shippedAt = new Date().toISOString()

    if (next === 'delivered') patch.deliveredAt = new Date().toISOString()
    await order.fill(patch).save()

    const messages: Record<typeof next, [string, string, string]> = {
      fulfilling: [
        'order-fulfilling',
        'Order being prepared',
        'The seller is preparing your order.',
      ],
      shipped: ['order-shipped', 'Order shipped', 'Your order is on its way.'],
      delivered: ['order-delivered', 'Order delivered', 'Your order has been delivered.'],
      cancelled: ['order-cancelled', 'Order cancelled', 'The seller cancelled your order.'],
    }

    await this.notifyBuyer(order, ...messages[next])

    if (next === 'delivered') {
      await awardGamification(order.sellerId, {
        type: 'order-completed',
        key: `order-completed:${order.id}`,
        meta: { onTime: true },
      })
    }

    return this.respond(order, `Order marked as ${next}`)
  }

  /**
   * GET /me/seller/sales/summary — headline sales metrics: lifetime delivered
   * revenue, order counts by state, and the average paid→shipped SLA in days.
   */
  async salesSummary() {
    const orders = (await MarketplaceOrder.query().where({ sellerId: this.userId() }).get()).all()

    const counts: Record<string, number> = {}
    let revenue = 0
    const slaDays: number[] = []

    for (const order of orders) {
      const status = String(order.getAttribute('status'))

      counts[status] = (counts[status] ?? 0) + 1
      if (status === 'delivered') revenue += Number(order.getAttribute('subtotal') ?? 0)

      const paidAt = order.getAttribute('paidAt') as string | null
      const shippedAt = order.getAttribute('shippedAt') as string | null

      if (paidAt && shippedAt) {
        slaDays.push((new Date(shippedAt).getTime() - new Date(paidAt).getTime()) / 86_400_000)
      }
    }

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        totalOrders: orders.length,
        ordersByStatus: counts,
        deliveredRevenue: revenue,
        avgFulfilmentDays: slaDays.length ? slaDays.reduce((a, b) => a + b, 0) / slaDays.length : 0,
      },
    }
  }

  /** PATCH /me/sales/:order/ship — seller marks a paid order shipped. */
  async ship() {
    const order = await this.sellerOrder()

    if (order.status !== 'paid') throw new RequestException('Only a paid order can be shipped', 422)

    await order
      .fill({ status: 'shipped', fulfilmentStatus: 'shipped', shippedAt: new Date().toISOString() })
      .save()
    await this.notifyBuyer(order, 'order-shipped', 'Order shipped', 'Your order is on its way.')

    return this.respond(order, 'Order marked as shipped')
  }

  /** PATCH /me/sales/:order/deliver — seller marks a shipped order delivered. */
  async deliver() {
    const order = await this.sellerOrder()

    if (order.status !== 'shipped')
      throw new RequestException('Only a shipped order can be delivered', 422)

    await order
      .fill({
        status: 'delivered',
        fulfilmentStatus: 'delivered',
        deliveredAt: new Date().toISOString(),
      })
      .save()
    await this.notifyBuyer(
      order,
      'order-delivered',
      'Order delivered',
      'Your order has been delivered.',
    )
    await awardGamification(order.sellerId, {
      type: 'order-completed',
      key: `order-completed:${order.id}`,
      meta: { onTime: true },
    })

    return this.respond(order, 'Order marked as delivered')
  }

  private async buyerOrder(): Promise<MarketplaceOrder> {
    const order = await MarketplaceOrder.query()
      .with(['lines'])
      .findOrFail(String(this.params.order))

    if (order.buyerId !== this.userId()) throw new RequestException('Order not found', 404)

    return order
  }

  private async sellerOrder(): Promise<MarketplaceOrder> {
    const order = await MarketplaceOrder.query().findOrFail(String(this.params.order))

    if (order.sellerId !== this.userId()) throw new RequestException('Order not found', 404)

    return order
  }

  private async notifyBuyer(
    order: MarketplaceOrder,
    type: string,
    title: string,
    description: string,
  ): Promise<void> {
    await notify({
      userId: order.buyerId,
      recipientRole: 'client',
      type,
      title,
      description,
      actionLink: `/orders/${order.id}`,
      meta: { orderId: order.id, contextType: 'order', contextId: order.id },
      dedupeKey: `${type}:${order.id}`,
    })
  }

  private async respond(order: MarketplaceOrder, message: string) {
    await order.load('lines')

    return new MarketplaceOrderResource(order).additional({
      status: 'success',
      message,
      code: 200,
    })
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}
