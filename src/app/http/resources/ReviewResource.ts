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
            creatorId: this.creatorId,
            clientName: this.clientName ?? null,
            clientInitials: this.clientInitials ?? null,
            rating: Number(this.rating ?? 0),
            body: this.body,
            garmentTag: this.garmentTag ?? null,
            creatorReply: this.creatorReply ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
