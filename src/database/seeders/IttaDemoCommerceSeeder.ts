import { listableFor, listableImage } from 'src/app/support/checkout'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { MarketListing } from 'src/app/models/MarketListing'
import { MarketplaceOrder } from 'src/app/models/MarketplaceOrder'
import { OrderLine } from 'src/app/models/OrderLine'
import { Seeder } from '@arkstack/database'
import type { User } from 'src/app/models/User'
import { faker } from './IttaDemoSeederSupport'

/**
 * Marketplace purchases — clients buying from sellers' listings, so the client
 * order history and the seller fulfilment queue both look busy. One order per
 * seller (matching checkout), 1–3 lines each, with a realistic spread of
 * paid / shipped / delivered states. Runs after the discovery seeder, which
 * stocks the sellers.
 */
const ORDERS_PER_CLIENT = [1, 3] as const
const LINES_PER_ORDER = [1, 3] as const
const QTY_PER_LINE = [1, 3] as const

export class IttaDemoCommerceSeeder extends Seeder {
    public async run (): Promise<void> {
        await MarketplaceOrder.transaction(async () => {
            const clients = (await ClientProfile.query().with('user').get()).all()
                .map(profile => profile.getAttribute('user') as User | undefined)
                .filter((user): user is User => Boolean(user))

            const listingsBySeller = await this.listingsBySeller()
            const sellerIds = [...listingsBySeller.keys()]
            if (!sellerIds.length || !clients.length) return

            for (const client of clients) {
                // Idempotent: skip a client who already has orders.
                if (await MarketplaceOrder.query().where({ buyerId: client.id }).first()) continue

                const orderCount = faker.number.int({ min: ORDERS_PER_CLIENT[0], max: ORDERS_PER_CLIENT[1] })
                for (let o = 0; o < orderCount; o++) {
                    const sellerId = faker.helpers.arrayElement(sellerIds)
                    if (sellerId === client.id) continue

                    const stock = listingsBySeller.get(sellerId)!
                    const picked = faker.helpers.arrayElements(
                        stock,
                        Math.min(stock.length, faker.number.int({ min: LINES_PER_ORDER[0], max: LINES_PER_ORDER[1] })),
                    )
                    if (picked.length) await this.createOrder(client.id, sellerId, picked)
                }
            }
        })
    }

    /** Group every marketplace listing by its seller (userId). */
    private async listingsBySeller (): Promise<Map<string, MarketListing[]>> {
        const grouped = new Map<string, MarketListing[]>()
        for (const listing of (await MarketListing.query().get()).all()) {
            const sellerId = String(listing.getAttribute('userId'))
            const bucket = grouped.get(sellerId) ?? []
            bucket.push(listing)
            grouped.set(sellerId, bucket)
        }

        return grouped
    }

    /** Persist one order + its lines, with fulfilment state matching the status. */
    private async createOrder (buyerId: string, sellerId: string, listings: MarketListing[]): Promise<void> {
        const lines = listings.map(listing => {
            const unitPrice = Number(listing.getAttribute('price') ?? 0)
            const quantity = faker.number.int({ min: QTY_PER_LINE[0], max: QTY_PER_LINE[1] })

            return { listing, unitPrice, quantity, lineTotal: unitPrice * quantity }
        })
        const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0)

        // Status flow is paid → shipped → delivered; weight toward delivered so
        // the marketplace reads as an active, selling store.
        const stage = faker.helpers.arrayElement(['delivered', 'delivered', 'shipped', 'paid'] as const)
        const fulfilmentStatus = stage === 'delivered' ? 'delivered' : stage === 'shipped' ? 'shipped' : 'unfulfilled'

        const order = await new MarketplaceOrder().fill({
            buyerId,
            sellerId,
            addressId: null,
            subtotal,
            shippingFee: 0,
            buyerCommission: 0,
            total: subtotal,
            currency: 'NGN',
            status: stage,
            fulfilmentStatus,
            paymentReference: `seed_${faker.string.alphanumeric(16)}`,
            paidAt: faker.date.recent({ days: 30 }).toISOString(),
            shippedAt: stage === 'paid' ? null : faker.date.recent({ days: 20 }).toISOString(),
            deliveredAt: stage === 'delivered' ? faker.date.recent({ days: 10 }).toISOString() : null,
        }).save()

        for (const line of lines) {
            await new OrderLine().fill({
                orderId: order.id,
                marketListingId: line.listing.id,
                listableType: line.listing.getAttribute('listableType'),
                listableId: line.listing.getAttribute('listableId'),
                name: line.listing.getAttribute('name'),
                // Snapshot the product image at purchase time (BACKEND_TODO §29.y).
                imageUrl: listableImage(await listableFor(line.listing)),
                variant: null,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                lineTotal: line.lineTotal,
            }).save()
        }
    }
}
