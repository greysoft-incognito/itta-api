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
            userId: this.userId,
            title: this.title,
            price: this.price,
            imageUrl: this.imageUrl,
            imageRatio: this.imageRatio,
            rating: this.rating,
            sewedCount: this.sewedCount,
            audience: this.audience,
            location: this.location,
            category: this.category,
            sizes: this.sizes ?? [],
            tag: this.tag,
            description: this.description,
            images: this.images ?? [],
            isBookmarked: this.liked ?? this.isBookmarked,
            bookmarksCount: Number(this.likesCount ?? 0),
            designerName: this.designerName,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
