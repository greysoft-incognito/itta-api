import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * DesignResource
 *
 * Mirrors the frontend `Design` contract in itta/src/types/domain.ts.
 * `audience`, `location`, `category`, `sizes`, and `tag` are additive
 * discovery/filter fields the contract does not define.
 */
export default class DesignResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof DesignResource
     */
    data () {
        // A locked premium design returns a teaser only: the heavy content
        // (full image set, variants, description) is withheld until the viewer
        // has Itta Plus.
        const locked = Boolean(this.locked)

        return {
            id: this.id,
            fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
            catalogId: this.catalogId ?? null,
            creatorId: this.userId,
            creatorName: this.designerName ?? null,
            title: this.title,
            price: this.price,
            rating: this.rating ?? null,
            reviewCount: Number(this.reviewCount ?? 0),
            soldCount: Number(this.soldCount ?? 0),
            swatch: this.swatch ?? null,
            imageUrl: this.imageUrl ?? null,
            imageRatio: this.imageRatio ?? null,
            images: locked ? [] : (this.images ?? []),
            variants: locked ? [] : (this.variants ?? []),
            isPremium: Boolean(this.isPremium),
            locked,
            bookmarked: Boolean(this.liked),
            bookmarksCount: Number(this.likesCount ?? 0),
            audience: this.audience ?? null,
            location: this.location ?? null,
            category: this.category ?? null,
            sizes: this.sizes ?? [],
            tag: this.tag ?? null,
            description: locked ? null : (this.description ?? null),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
