import { Resource } from 'resora'

/**
 * DesignResource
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
            fashionId: this.fashionId ?? this.resource.getAttribute('fashionId')?.value ?? null,
            userId: this.userId,
            title: this.title,
            price: this.price,
            imageUrl: this.imageUrl ?? null,
            imageRatio: this.imageRatio ?? null,
            rating: this.rating ?? null,
            sewedCount: this.sewedCount ?? null,
            audience: this.audience ?? null,
            location: this.location ?? null,
            category: this.category ?? null,
            sizes: this.sizes ?? [],
            tag: this.tag ?? null,
            description: this.description ?? null,
            images: this.images ?? [],
            isBookmarked: Boolean(this.liked ?? this.isBookmarked),
            bookmarksCount: Number(this.likesCount ?? 0),
            designerName: this.designerName ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
