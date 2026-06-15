import { listableFor, stockOf } from 'src/app/support/checkout'

import { Address } from '@app/models/Address'
import { BaseController } from '@controllers/BaseController'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { MarketListing } from '@app/models/MarketListing'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import MarketplaceOrderResource from 'src/app/http/resources/MarketplaceOrderResource'
import { OrderLine } from '@app/models/OrderLine'
import { RequestException } from '@arkstack/common'

interface ResolvedItem {
    listing: MarketListing
    quantity: number
    variant: Record<string, unknown> | null
    unitPrice: number
}

/**
 * CheckoutController
 *
 * Turns a cart into pending-payment marketplace orders — one per seller —
 * validating stock and the destination (a shipping address, or a creator for
 * shipped-to-creator fabric). Payment is initialized separately.
 */
export default class CheckoutController extends BaseController {
    async create () {
        const buyerId = this.userId()
        const data = await this.validate({
            items: ['required', 'array'],
            addressId: ['nullable', 'string'],
            shipToCreatorId: ['nullable', 'string'],
            sewRequestId: ['nullable', 'string'],
        })

        const items = (data.items ?? []) as Array<Record<string, unknown>>
        if (!items.length) throw new RequestException('Your cart is empty', 422)

        const address = await this.resolveAddress(data.addressId, buyerId)
        const shipToCreatorId = await this.resolveShipToCreator(data.shipToCreatorId)
        if (!address && !shipToCreatorId) throw new RequestException('A shipping address is required', 422)

        const resolved = await this.resolveItems(items)

        const orders = await MarketplaceOrder.transaction(async () => {
            const created: MarketplaceOrder[] = []
            for (const [sellerId, group] of this.groupBySeller(resolved)) {
                const subtotal = group.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
                const order = await new MarketplaceOrder().fill({
                    buyerId,
                    sellerId,
                    addressId: address?.id ?? null,
                    shipToCreatorId,
                    sewRequestId: (data.sewRequestId as string) ?? null,
                    subtotal,
                    shippingFee: 0,
                    total: subtotal,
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

        return {
            status: 'success',
            message: 'Order created',
            code: 201,
            data: { orders: orders.map(order => new MarketplaceOrderResource(order).data()) },
        }
    }

    private async resolveItems (items: Array<Record<string, unknown>>): Promise<ResolvedItem[]> {
        const resolved: ResolvedItem[] = []

        for (const item of items) {
            const listing = await MarketListing.query().find(String(item.listingId))
            if (!listing) throw new RequestException(`Listing ${item.listingId} is unavailable`, 422)

            const quantity = Math.max(1, Math.trunc(Number(item.quantity ?? 1)))
            const stock = stockOf(await listableFor(listing))
            if (stock != null && stock < quantity) {
                throw new RequestException(`${listing.name} only has ${stock} left in stock`, 422)
            }

            resolved.push({
                listing,
                quantity,
                variant: (item.variant as Record<string, unknown>) ?? null,
                unitPrice: Number(listing.price ?? 0),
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

    private async resolveShipToCreator (creatorId: unknown): Promise<string | null> {
        if (!creatorId) return null

        const creator = await CreatorProfile.query().find(String(creatorId))
        if (!creator) throw new RequestException('The selected creator is unavailable', 422)

        return creator.id
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
