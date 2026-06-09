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
            fashionId: this.fashionId?.value ?? null,
            userId: this.userId,
            name: this.name,
            tag: this.tag,
            imageUrl: this.imageUrl ?? null,
            pricePerUnit: this.pricePerUnit ?? null,
            tags: this.tags ?? [],
            description: this.description ?? null,
            isBookmarked: Boolean(this.liked ?? this.isBookmarked),
            bookmarksCount: Number(this.likesCount ?? 0),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
