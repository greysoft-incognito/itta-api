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
            images: this.images ?? [],
            variants: this.variants ?? [],
            isPremium: Boolean(this.isPremium),
            bookmarked: Boolean(this.liked),
            bookmarksCount: Number(this.likesCount ?? 0),
            audience: this.audience ?? null,
            location: this.location ?? null,
            category: this.category ?? null,
            sizes: this.sizes ?? [],
            tag: this.tag ?? null,
            description: this.description ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
