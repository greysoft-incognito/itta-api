import { listableFor, listableImage, stockOf } from 'src/app/support/checkout'

import { Address } from '@app/models/Address'
import { BaseController } from '@controllers/BaseController'
import { TailorProfile } from '@app/models/TailorProfile'
import { MarketListing } from '@app/models/MarketListing'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import MarketplaceOrderCollection from '../../resources/MarketplaceOrderCollection'
import { OrderLine } from '@app/models/OrderLine'
import { RequestException } from '@arkstack/common'
import { commissionBps } from '@app/support/settings'

interface ResolvedItem {
    listing: MarketListing
    quantity: number
    variant: Record<string, unknown> | null
    unitPrice: number
    imageUrl: string | null
}

/**
 * CheckoutController
 *
 * Turns a cart into pending-payment marketplace orders — one per seller —
 * validating stock and the destination (a shipping address, or a tailor for
 * shipped-to-tailor fabric). Payment is initialized separately.
 */
export default class CheckoutController extends BaseController {
    async create () {
        const buyerId = this.userId()
        const data = await this.validate({
            items: ['required', 'array'],
            addressId: ['nullable', 'string'],
            shipToProviderId: ['nullable', 'string'],
            sewRequestId: ['nullable', 'string'],
        })

        const items = (data.items ?? []) as Array<Record<string, unknown>>
        if (!items.length) throw new RequestException('Your cart is empty', 422)

        const address = await this.resolveAddress(data.addressId, buyerId)
        const shipToProviderId = await this.resolveShipToProvider(data.shipToProviderId)
        if (!address && !shipToProviderId) throw new RequestException('A shipping address is required', 422)

        const resolved = await this.resolveItems(items)

        // Buy-side commission is charged on top of the subtotal, by the buyer's
        // account type (`commission_bps:{role}:buy`). 0 unless a rate is set.
        const buyBps = await commissionBps(this.ctx.req.user!.role, 'buy')

        const orders = await MarketplaceOrder.transaction(async () => {
            const created: MarketplaceOrder[] = []
            for (const [sellerId, group] of this.groupBySeller(resolved)) {
                const subtotal = group.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
                const buyerCommission = Math.round(subtotal * buyBps / 10_000)
                const order = await new MarketplaceOrder().fill({
                    buyerId,
                    sellerId,
                    addressId: address?.id ?? null,
                    shipToProviderId,
                    sewRequestId: (data.sewRequestId as string) ?? null,
                    subtotal,
                    shippingFee: 0,
                    buyerCommission,
                    total: subtotal + buyerCommission,
                    currency: 'NGN',
                    status: 'pending_payment',
                    fulfilmentStatus: 'unfulfilled',
                }).save()

                for (const item of group) {
                    await new OrderLine().fill({
                        orderId: order.id,
                        marketListingId: item.listing.id,
                        listableType: item.listing.listableType,
                        listableId: item.listing.listableId,
                        name: item.listing.name,
                        imageUrl: item.imageUrl,
                        variant: item.variant,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        lineTotal: item.unitPrice * item.quantity,
                    }).save()
                }

                created.push(order)
            }

            return created
        })

        for (const order of orders) await order.load('lines')

        return new MarketplaceOrderCollection(orders).additional({
            status: 'success',
            message: 'Order created',
            code: 201,
        })
    }

    private async resolveItems (items: Array<Record<string, unknown>>): Promise<ResolvedItem[]> {
        const resolved: ResolvedItem[] = []

        for (const item of items) {
            const listing = await MarketListing.query().find(String(item.listingId))
            if (!listing) throw new RequestException(`Listing ${item.listingId} is unavailable`, 422)

            const quantity = Math.max(1, Math.trunc(Number(item.quantity ?? 1)))
            const listable = await listableFor(listing)
            const stock = stockOf(listable)
            if (stock != null && stock < quantity) {
                throw new RequestException(`${listing.name} only has ${stock} left in stock`, 422)
            }

            resolved.push({
                listing,
                quantity,
                variant: (item.variant as Record<string, unknown>) ?? null,
                unitPrice: Number(listing.price ?? 0),
                // Snapshot the product image at purchase time (BACKEND_TODO §29.y).
                imageUrl: listableImage(listable),
            })
        }

        return resolved
    }

    private groupBySeller (items: ResolvedItem[]): Map<string, ResolvedItem[]> {
        const groups = new Map<string, ResolvedItem[]>()
        for (const item of items) {
            const seller = item.listing.userId
            if (!groups.has(seller)) groups.set(seller, [])
            groups.get(seller)!.push(item)
        }

        return groups
    }

    private async resolveAddress (addressId: unknown, buyerId: string): Promise<Address | null> {
        if (!addressId) return null

        const address = await Address.query().where({ id: String(addressId), userId: buyerId }).first()
        if (!address) throw new RequestException('Address not found', 422)

        return address
    }

    private async resolveShipToProvider (providerId: unknown): Promise<string | null> {
        if (!providerId) return null

        const tailor = await TailorProfile.query().find(String(providerId))
        if (!tailor) throw new RequestException('The selected tailor is unavailable', 422)

        return tailor.id
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
