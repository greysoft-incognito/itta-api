import { BaseController } from '@controllers/BaseController'
import { MarketListing } from '@app/models/MarketListing'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import MarketplaceOrderCollection from 'src/app/http/resources/MarketplaceOrderCollection'
import MarketplaceOrderResource from 'src/app/http/resources/MarketplaceOrderResource'
import { Refund } from '@app/models/Refund'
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
    async listings () {
        const status = this.query.status ? String(this.query.status) : null
        const paginator = await MarketListing.query()
            .with(['user'])
            .when(this.query.kind, q => q.where({ kind: String(this.query.kind) }))
            .when(this.query.sellerId, q => q.where({ userId: String(this.query.sellerId) }))
            .when(status === 'published', q => q.whereRaw('taken_down_at IS NULL'))
            .when(status === 'unpublished', q => q.whereRaw('taken_down_at IS NOT NULL'))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        const data = paginator.data.all().map(listing => ({
            id: listing.id,
            name: listing.name,
            kind: listing.kind,
            category: listing.category ?? null,
            sellerId: listing.userId,
            price: Number(listing.price ?? 0),
            soldCount: Number(listing.soldCount ?? 0),
            takenDownAt: listing.takenDownAt ?? null,
        }))

        return { status: 'success', message: 'OK', code: 200, data, meta: paginator.meta }
    }

    /** Hide a listing from the marketplace. */
    async unpublish () {
        const listing = await MarketListing.query().findOrFail(String(this.params.listing))
        await listing.fill({ takenDownAt: new Date() }).save()
        await recordAdminAction(this.ctx, { action: 'listing.unpublish', targetType: 'MarketListing', targetId: listing.id })

        return { status: 'success', message: 'Listing unpublished', code: 200, data: { id: listing.id } }
    }

    /** Restore a hidden listing. */
    async publish () {
        const listing = await MarketListing.query().findOrFail(String(this.params.listing))
        await listing.fill({ takenDownAt: null }).save()
        await recordAdminAction(this.ctx, { action: 'listing.publish', targetType: 'MarketListing', targetId: listing.id })

        return { status: 'success', message: 'Listing published', code: 200, data: { id: listing.id } }
    }

    /** Every marketplace order; `?status=`, `?buyerId=`, `?sellerId=`. */
    async orders () {
        const query = MarketplaceOrder.query()
            .with(['lines'])
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .when(this.query.buyerId, q => q.where({ buyerId: String(this.query.buyerId) }))
            .when(this.query.sellerId, q => q.where({ sellerId: String(this.query.sellerId) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new MarketplaceOrderCollection(await query.paginate(perPage(this.query)))
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Inspect any order, with lines + refund state. */
    async order () {
        const order = await MarketplaceOrder.query().with(['lines']).findOrFail(String(this.params.order))
        const refund = await Refund.query().where({ orderId: order.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).first()
        order.setAttribute('refundStatus', refund?.status ?? null)
        order.setAttribute('refundedAmount', refund ? Number(refund.amount ?? 0) : null)

        return new MarketplaceOrderResource(order).additional({ status: 'success', message: 'OK', code: 200 })
    }
}
