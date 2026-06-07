import { Resource } from 'resora'

/**
 * FabricResource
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
            userId: this.userId,
            name: this.name,
            tag: this.tag,
            imageUrl: this.imageUrl,
            pricePerUnit: this.pricePerUnit,
            tags: this.tags ?? [],
            description: this.description,
            isBookmarked: this.liked ?? this.isBookmarked,
            bookmarksCount: Number(this.likesCount ?? 0),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
