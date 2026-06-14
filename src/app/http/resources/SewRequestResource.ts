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
        const user = this.resource.getAttribute?.('user') as { getAttribute?: (k: string) => unknown, name?: string } | undefined

        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            clientId: this.userId,
            clientName: (user?.getAttribute?.('name') ?? user?.name ?? null) as string | null,
            body: this.body,
            tags: this.tags ?? [],
            budget: { kind: this.budgetKind ?? 'open', amount: this.budgetAmount ?? null },
            desiredDeliveryDays: this.desiredDeliveryDays ?? null,
            location: this.location ?? null,
            images: this.images ?? [],
            taggedStyleIds: this.taggedStyleIds ?? [],
            bidGates: this.bidGates ?? null,
            visuals: this.resource.getAttribute?.('visuals') ?? [],
            bidCount: Number(this.resource.getAttribute?.('bidsCount') ?? this.bidsCount ?? 0),
            status: this.status,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
