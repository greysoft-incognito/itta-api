import AdminListingCollection from 'src/app/http/resources/AdminListingCollection'
import AdminListingResource from 'src/app/http/resources/AdminListingResource'
import { BaseController } from '@controllers/BaseController'
import { MarketListing } from '@app/models/MarketListing'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import MarketplaceOrderCollection from 'src/app/http/resources/MarketplaceOrderCollection'
import MarketplaceOrderResource from 'src/app/http/resources/MarketplaceOrderResource'
import { OrderLine } from '@app/models/OrderLine'
import { Refund } from '@app/models/Refund'
import { hydrateListingSellerAvatars } from '@app/support/admin-avatars'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/MarketplaceController
 *
 * Marketplace oversight: view every listing (any seller, published or not),
 * unpublish/restore a listing, and inspect any order. Gated by
 * `marketplace.manage`, host-gated, audited. Listing CRUD by sellers stays in
 * the catalog controllers.
 */
export default class AdminMarketplaceController extends BaseController {
  /** Every listing; `?kind=`, `?sellerId=`, `?status=published|unpublished`. */
  async listings() {
    const status = this.query.status ? String(this.query.status) : null
    const paginator = await MarketListing.query()
      .with(['user'])
      .when(this.query.kind, (q) => q.where({ kind: String(this.query.kind) }))
      .when(this.query.sellerId, (q) => q.where({ userId: String(this.query.sellerId) }))
      .when(status === 'published', (q) => q.whereRaw('taken_down_at IS NULL'))
      .when(status === 'unpublished', (q) => q.whereRaw('taken_down_at IS NOT NULL'))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    await hydrateListingSellerAvatars(paginator.data.all())

    return new AdminListingCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Inspect a single listing with its seller + recent orders, for the detail surface. */
  async listing() {
    const listing = await MarketListing.query()
      .with(['user'])
      .findOrFail(String(this.params.listing))

    await hydrateListingSellerAvatars([listing])

    // Recent orders that include this listing (via order lines), newest first.
    const lines = (
      await OrderLine.query()
        .where({ marketListingId: listing.id })
        .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
        .limit(25)
        .get()
    ).all()
    const orderIds = [...new Set(lines.map((l) => String(l.getAttribute('orderId'))))]
    const orders = orderIds.length
      ? (
          await MarketplaceOrder.query()
            .whereIn('id', orderIds as never)
            .get()
        ).all()
      : []
    const orderById = new Map(orders.map((o) => [String(o.id), o]))

    listing.setAttribute(
      'orders',
      lines
        .map((line) => {
          const order = orderById.get(String(line.getAttribute('orderId')))

          return {
            id: order?.id ?? null,
            status: order?.getAttribute('status') ?? null,
            buyerId: order?.getAttribute('buyerId') ?? null,
            total: Number(order?.getAttribute('total') ?? 0),
            quantity: Number(line.getAttribute('quantity') ?? 0),
            createdAt: order?.getAttribute('createdAt') ?? line.getAttribute('createdAt'),
          }
        })
        .filter((o) => o.id),
    )

    return new AdminListingResource(listing).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Hide a listing from the marketplace. */
  async unpublish() {
    const listing = await MarketListing.query().findOrFail(String(this.params.listing))

    await listing.fill({ takenDownAt: new Date() }).save()
    await recordAdminAction(this.ctx, {
      action: 'listing.unpublish',
      targetType: 'MarketListing',
      targetId: listing.id,
    })

    return {
      status: 'success',
      message: 'Listing unpublished',
      code: 200,
      data: { id: listing.id },
    }
  }

  /** Restore a hidden listing. */
  async publish() {
    const listing = await MarketListing.query().findOrFail(String(this.params.listing))

    await listing.fill({ takenDownAt: null }).save()
    await recordAdminAction(this.ctx, {
      action: 'listing.publish',
      targetType: 'MarketListing',
      targetId: listing.id,
    })

    return { status: 'success', message: 'Listing published', code: 200, data: { id: listing.id } }
  }

  /** Every marketplace order; `?status=`, `?buyerId=`, `?sellerId=`. */
  async orders() {
    const query = MarketplaceOrder.query()
      .with(['lines'])
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .when(this.query.buyerId, (q) => q.where({ buyerId: String(this.query.buyerId) }))
      .when(this.query.sellerId, (q) => q.where({ sellerId: String(this.query.sellerId) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    return new MarketplaceOrderCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Inspect any order, with lines + refund state. */
  async order() {
    const order = await MarketplaceOrder.query()
      .with(['lines'])
      .findOrFail(String(this.params.order))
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
}
