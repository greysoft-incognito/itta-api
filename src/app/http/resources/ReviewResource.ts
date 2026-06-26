import { Resource } from 'resora'

/**
 * ReviewResource
 *
 * Mirrors the frontend order `Review` contract.
 */
export default class ReviewResource extends Resource {
    data () {
        return {
            id: this.id,
            orderId: this.orderId,
            providerId: this.providerId,
            clientName: this.clientName ?? null,
            clientInitials: this.clientInitials ?? null,
            rating: Number(this.rating ?? 0),
            // `body` is a private member on resora's Resource base — read via the model.
            body: this.resource.getAttribute('body'),
            garmentTag: this.garmentTag ?? null,
            // Resolved by the controller from the review's media attachments.
            photos: this.resource.getAttribute('photoUrls') ?? [],
            providerReply: this.providerReply ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
