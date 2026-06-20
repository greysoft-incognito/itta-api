import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

/** A marketplace listing as seen in admin oversight (any seller, any state). */
export default class AdminListingResource extends Resource {
    data () {
        const seller = this.resource.getAttribute('user') as { getAttribute (k: string): unknown } | null
        const sellerName = seller
            ? `${read(seller, 'firstName') ?? ''} ${read(seller, 'lastName') ?? ''}`.trim() || null
            : null
        const orders = (this.resource.getAttribute('orders') ?? []) as unknown[]

        return {
            id: this.id,
            name: this.name,
            kind: this.kind,
            category: this.category ?? null,
            sellerId: this.userId,
            sellerName,
            sellerEmail: seller ? (read(seller, 'email') ?? null) : null,
            sellerAvatarUrl: (this.resource.getAttribute('sellerAvatarUrl') ?? null) as string | null,
            price: Number(this.price ?? 0),
            soldCount: Number(this.soldCount ?? 0),
            takenDownAt: this.takenDownAt ?? null,
            // Recent orders that include this listing (attached on the detail route).
            orders: orders.map(o => ({
                id: read(o, 'id'),
                status: read(o, 'status'),
                buyerId: read(o, 'buyerId'),
                quantity: Number(read(o, 'quantity') ?? 0),
                total: Number(read(o, 'total') ?? 0),
                createdAt: read(o, 'createdAt'),
            })),
        }
    }
}
