import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * SewRequestResource (public sew post)
 *
 * Mirrors the frontend `SewPost` contract. `visuals` (resolved tagged styles +
 * uploads) and `bidCount` are computed by the controller and attached before
 * serialization.
 */
export default class SewRequestResource extends Resource {
    data () {
        const user = this.resource.getAttribute?.('user')
        const acceptedBidId = this.acceptedBidId ?? null

        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            clientId: this.userId,
            clientName: (user?.getAttribute?.('name') ?? user?.name ?? null) as string | null,
            clientAvatarUrl: (this.resource.getAttribute?.('clientAvatarUrl') ?? null) as string | null,
            body: this.resource.getAttribute?.('body'),
            tags: this.tags ?? [],
            budget: { kind: this.budgetKind ?? 'open', amount: this.budgetAmount ?? null },
            desiredDeliveryDays: this.desiredDeliveryDays ?? null,
            location: this.location ?? null,
            // From media attachments (hydrated by the controller), falling back to
            // the legacy/seed `images` column when none are attached.
            images: this.attachedImages() ?? (this.images ?? []),
            taggedStyleIds: this.taggedStyleIds ?? [],
            bidGates: this.bidGates ?? null,
            targetGender: this.targetGender ?? null,
            visuals: this.resource.getAttribute?.('visuals') ?? [],
            bidCount: Number(this.resource.getAttribute?.('bidsCount') ?? this.bidsCount ?? 0),
            // `status` is the stored open/closed flag; `state` is the FE's tri-state
            // (awarded wins once a bid is accepted) so it needn't cross-fetch bids.
            status: this.status,
            state: acceptedBidId ? 'awarded' : (this.status ?? 'open'),
            acceptedBidId,
            // §8.x: the order the accepted bid produced, so an awarded post links
            // straight to it instead of dropping the user on /orders to hunt.
            orderId: this.orderId ?? null,
            closedAt: this.closedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }

    /** Hydrated attached-image URLs, or null to fall back to the legacy column. */
    private attachedImages (): string[] | null {
        const urls = this.resource.getAttribute?.('imageUrls') as string[] | undefined

        return urls && urls.length ? urls : null
    }
}
