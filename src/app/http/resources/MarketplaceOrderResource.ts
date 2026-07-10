import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

function lineData (line: unknown) {
    return {
        id: read(line, 'id'),
        marketListingId: read(line, 'marketListingId') ?? null,
        listableType: read(line, 'listableType'),
        listableId: read(line, 'listableId'),
        name: read(line, 'name'),
        imageUrl: read(line, 'imageUrl') ?? null,
        variant: read(line, 'variant') ?? null,
        quantity: Number(read(line, 'quantity') ?? 1),
        unitPrice: Number(read(line, 'unitPrice') ?? 0),
        lineTotal: Number(read(line, 'lineTotal') ?? 0),
    }
}

/**
 * MarketplaceOrderResource
 *
 * A marketplace order with its lines and commercial/fulfilment state.
 */
export default class MarketplaceOrderResource extends Resource {
    data () {
        const lines = (this.resource.getAttribute?.('lines') ?? []) as unknown[]

        return {
            id: this.id,
            buyerId: this.buyerId,
            sellerId: this.sellerId,
            addressId: this.addressId ?? null,
            shipToProviderId: this.shipToProviderId ?? null,
            sewRequestId: this.sewRequestId ?? null,
            subtotal: Number(this.subtotal ?? 0),
            shippingFee: Number(this.shippingFee ?? 0),
            buyerCommission: Number(this.buyerCommission ?? 0),
            total: Number(this.total ?? 0),
            currency: this.currency ?? 'NGN',
            status: this.status,
            fulfilmentStatus: this.fulfilmentStatus,
            paymentReference: this.paymentReference ?? null,
            trackingNumber: this.trackingNumber ?? null,
            paidAt: this.paidAt ?? null,
            shippedAt: this.shippedAt ?? null,
            deliveredAt: this.deliveredAt ?? null,
            // Refund money-movement state (attached on detail; null when none/not loaded).
            refundStatus: (this.resource.getAttribute?.('refundStatus') ?? null) as string | null,
            refundedAmount: (this.resource.getAttribute?.('refundedAmount') ?? null) as number | null,
            lines: lines.map(lineData),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
