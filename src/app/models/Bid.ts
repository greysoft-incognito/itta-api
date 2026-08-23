import { CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { HasFashionId } from '@app/traits/HasFashionId'
import { MoneyCast } from './Casts/MoneyCast'

export type BidStatus = 'pending' | 'shortlisted' | 'accepted' | 'declined'

/**
 * Bid
 *
 * A tailor's offer on a public sew post. The tailor identity fields
 * (name, rating, Pro state, avatar, portfolio swatches) are snapshotted at
 * placement so the bid stays evidential if the profile later changes.
 */
export class Bid extends use(HasFashionId, Model) {
    protected static table = 'bids'

    declare id: string
    declare postId: string
    declare providerType: string
    declare providerId: string
    declare providerName: string
    declare providerRating: number
    declare providerProSubscriber: boolean
    declare providerAvatarSwatch?: string | null
    declare portfolioSampleSwatches?: string[] | null
    declare amount: number
    declare estimatedDays: number
    declare message?: string | null
    declare viewedByClient: boolean
    declare status: BidStatus
    /**
     * The order this bid produced once accepted (§8.x). Stamped inside the
     * acceptance transaction so the awarded post links straight to its order
     * instead of dropping the user on /orders to hunt for it.
     */
    declare orderId?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        postId: 'post_id',
        providerType: 'provider_type',
        providerId: 'provider_id',
        providerName: 'provider_name',
        providerRating: 'provider_rating',
        providerProSubscriber: 'provider_pro_subscriber',
        providerAvatarSwatch: 'provider_avatar_swatch',
        portfolioSampleSwatches: 'portfolio_sample_swatches',
        estimatedDays: 'estimated_days',
        viewedByClient: 'viewed_by_client',
        orderId: 'order_id',
    }

    protected override casts: CastMap = {
        amount: MoneyCast,
        portfolioSampleSwatches: 'json',
        providerProSubscriber: 'boolean',
        viewedByClient: 'boolean',
    }

    protected static boot () {
        callTraitMethods(Bid, 'boot')
    }

    /** The profile that placed this bid (TailorProfile today; polymorphic). */
    provider () {
        return this.morphTo('provider', 'providerType', 'providerId')
    }
}
