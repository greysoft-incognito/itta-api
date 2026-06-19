import { Resource } from 'resora'

/**
 * RefundResource
 *
 * A refund's commercial + lifecycle state for the admin moderation surface.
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
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
