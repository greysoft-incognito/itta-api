import { Model } from 'arkormx'

export type FollowableType = 'TailorProfile' | 'ClientProfile' | 'SellerProfile'

/**
 * Follow
 *
 * A user following a tailor or client profile. The `followableType` is the
 * target profile's model class name, matching the polymorphic `followers`
 * relation on those models.
 */
export class Follow extends Model {
    protected static table = 'follows'

    declare id: string
    declare followerId: string
    declare followableType: FollowableType
    declare followableId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        followerId: 'follower_id',
        followableType: 'followable_type',
        followableId: 'followable_id',
    }
}
