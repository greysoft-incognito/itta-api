import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * BidResource
 *
 * Mirrors the frontend `Bid` contract, including the immutable creator-identity
 * snapshot captured at placement.
 */
export default class BidResource extends Resource {
    data () {
        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            postId: this.postId,
            creatorId: this.creatorId,
            creatorName: this.creatorName,
            creatorRating: Number(this.creatorRating ?? 0),
            creatorProSubscriber: Boolean(this.creatorProSubscriber),
            creatorAvatarSwatch: this.creatorAvatarSwatch ?? null,
            amount: this.amount,
            estimatedDays: this.estimatedDays,
            message: this.message ?? null,
            portfolioSampleSwatches: this.portfolioSampleSwatches ?? [],
            viewedByClient: Boolean(this.viewedByClient),
            status: this.status,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
