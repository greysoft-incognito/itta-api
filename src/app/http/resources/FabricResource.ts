import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * FabricResource
 *
 * Mirrors the frontend `Fabric` contract in itta/src/types/domain.ts.
 * `tag`, `tags`, and `description` are additive fields the contract does
 * not define. `sellerName` is derived from the owning user relationship.
 */
export default class FabricResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof FabricResource
     */
    data () {
        return {
            id: this.id,
            // The marketplace listing id (when `listing` is loaded) — a fabric is
            // viewed via `/marketplace/:listingId`, not by its own id.
            listingId: (this.resource.getAttribute?.('listing') as { getAttribute?: (k: string) => unknown } | undefined)
                ?.getAttribute?.('id') ?? null,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            name: this.name,
            category: this.category ?? null,
            pricePerUnit: this.pricePerUnit ?? null,
            unit: this.unit ?? null,
            swatch: this.swatch ?? null,
            imageUrl: this.imageUrl ?? null,
            images: this.images ?? [],
            sellerName: this.resource.getAttribute?.('user')?.getAttribute?.('name')
                ?? this.user?.name ?? null,
            sellerLocation: this.sellerLocation ?? null,
            rating: this.rating ?? null,
            reviewCount: Number(this.reviewCount ?? 0),
            soldCount: Number(this.soldCount ?? 0),
            colorVariants: this.colorVariants ?? [],
            bookmarked: Boolean(this.liked),
            bookmarksCount: Number(this.likesCount ?? 0),
            tag: this.tag ?? null,
            tags: this.tags ?? [],
            description: this.description ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
