import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

// A compact summary of the order a refund is against — attached on the detail
// endpoint so the finance role can see context without marketplace access.
function orderSummary (order: unknown) {
    if (!order) return null

    const lines = (read(order, 'lines') ?? []) as unknown[]

    return {
        id: read(order, 'id'),
        status: read(order, 'status'),
        buyerId: read(order, 'buyerId'),
        sellerId: read(order, 'sellerId'),
        subtotal: Number(read(order, 'subtotal') ?? 0),
        shippingFee: Number(read(order, 'shippingFee') ?? 0),
        total: Number(read(order, 'total') ?? 0),
        lines: lines.map((line) => ({
            name: read(line, 'name'),
            quantity: Number(read(line, 'quantity') ?? 1),
            lineTotal: Number(read(line, 'lineTotal') ?? 0),
        })),
    }
}

/**
 * RefundResource
 *
 * A refund's commercial + lifecycle state for the admin moderation surface.
 * The related order is included (as a summary) when attached on the detail route.
 */
export default class RefundResource extends Resource {
    data () {
        return {
            id: this.id,
            orderId: this.orderId,
            paymentTransactionId: this.paymentTransactionId,
            amount: Number(this.amount ?? 0),
            currency: this.currency ?? 'NGN',
            reason: this.resource.getAttribute('reason') ?? null,
            status: this.status,
            providerReference: this.providerReference ?? null,
            order: orderSummary(this.resource.getAttribute('order')),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
