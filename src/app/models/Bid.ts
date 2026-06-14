import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { CreatorProfile } from './CreatorProfile'
import { HasFashionId } from '@app/traits/HasFashionId'
import { MoneyCast } from './Casts/MoneyCast'

export type BidStatus = 'pending' | 'shortlisted' | 'accepted' | 'declined'

/**
 * Bid
 *
 * A creator's offer on a public sew post. The creator identity fields
 * (name, rating, Pro state, avatar, portfolio swatches) are snapshotted at
 * placement so the bid stays evidential if the profile later changes.
 */
export class Bid extends use(HasFashionId, Model) {
    protected static table = 'bids'

    declare id: string
    declare postId: string
    declare creatorId: string
    declare creatorName: string
    declare creatorRating: number
    declare creatorProSubscriber: boolean
    declare creatorAvatarSwatch?: string | null
    declare portfolioSampleSwatches?: string[] | null
    declare amount: number
    declare estimatedDays: number
    declare message?: string | null
    declare viewedByClient: boolean
    declare status: BidStatus
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        postId: 'post_id',
        creatorId: 'creator_id',
        creatorName: 'creator_name',
        creatorRating: 'creator_rating',
        creatorProSubscriber: 'creator_pro_subscriber',
        creatorAvatarSwatch: 'creator_avatar_swatch',
        portfolioSampleSwatches: 'portfolio_sample_swatches',
        estimatedDays: 'estimated_days',
        viewedByClient: 'viewed_by_client',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        portfolioSampleSwatches: 'json',
        creatorProSubscriber: 'boolean',
        viewedByClient: 'boolean',
    }

    protected static boot () {
        callTraitMethods(Bid, 'boot')
    }

    creatorProfile () {
        return this.belongsTo(CreatorProfile, 'creatorId', 'id')
    }
}
