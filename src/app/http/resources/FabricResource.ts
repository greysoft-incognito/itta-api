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
        const { liked, likesCount, ...data } = this.toObject()

        return {
            ...data,
            isBookmarked: liked,
            bookmarksCount: likesCount,
        }
    }
}
