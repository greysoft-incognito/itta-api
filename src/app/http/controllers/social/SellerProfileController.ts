import { BaseController } from '@controllers/BaseController'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { Follow } from '@app/models/Follow'
import { MarketListing } from '@app/models/MarketListing'
import { ProductReview } from '@app/models/ProductReview'
import PublicSellerProfileCollection from 'src/app/http/resources/PublicSellerProfileCollection'
import PublicSellerProfileResource from 'src/app/http/resources/PublicSellerProfileResource'
import { perPage } from '@arkstack/common'

export default class SellerProfileController extends BaseController {
    async index () {
        const viewerId = this.ctx.req.user?.id

        const query = SellerProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .scope('withFollowStats', viewerId)
            .when(this.query.search, q => q.whereRaw('"business_name" ILIKE ?', [`%${String(this.query.search)}%`]))
            // `filter=top` ranks for discovery server-side (rating, then on-time
            // reliability, then review volume) so paginated clients get a stable
            // best-first order across pages — no client-side re-ranking/over-fetch.
            .when(this.query.filter === 'top', q => {
                return q.orderBy({ rating: 'desc', reliabilityScore: 'desc', reviewCount: 'desc', id: 'asc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc', id: 'asc' })
            })

        return new PublicSellerProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    // GET /sellers/:seller — resolve by seller-profile id.
    async show () {
        return this.profileResponse({ id: String(this.params.seller) })
    }

    // GET /sellers/handle/:handle — resolve by the public username handle.
    async showByHandle () {
        return this.profileResponse({ username: String(this.params.handle) })
    }

    private async profileResponse (where: Record<string, unknown>) {
        const viewerId = this.ctx.req.user?.id

        const profile = await SellerProfile.query()
            .where(where)
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .scope('withFollowStats', viewerId)
            .firstOrFail()

        return new PublicSellerProfileResource(profile).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** Public reputation stats and the 5→1 star rating breakdown. */
    async stats () {
        const profile = await SellerProfile.query().findOrFail(String(this.params.seller))
        const listingIds = await this.listingIds(profile.userId)

        const followerCount = Number(
            await Follow.query().where({ followableType: 'SellerProfile', followableId: profile.id }).count(),
        )
        const ratingBreakdown = await Promise.all(
            [5, 4, 3, 2, 1].map(rating =>
                listingIds.length
                    ? ProductReview.query()
                        .where({ reviewableType: 'MarketListing', rating })
                        .whereIn('reviewableId', listingIds)
                        .count()
                        .then(Number)
                    : Promise.resolve(0)),
        )

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                rating: Number(profile.rating ?? 0),
                reviewCount: Number(profile.reviewCount ?? 0),
                fulfilledCount: Number(profile.fulfilledCount ?? 0),
                avgFulfilmentDays: Number(profile.avgFulfilmentDays ?? 0),
                reliabilityScore: Number(profile.reliabilityScore ?? 0),
                followerCount,
                ratingBreakdown,
            },
        }
    }

    /** Reviews aggregated across all of the seller's marketplace listings. */
    async reviews () {
        const profile = await SellerProfile.query().findOrFail(String(this.params.seller))
        const listings = await MarketListing.query().where({ userId: profile.userId }).get()
        const nameById = new Map(listings.all().map(l => [String(l.id), String(l.getAttribute('name') ?? '')]))
        const listingIds = [...nameById.keys()]

        const rows = listingIds.length
            ? (await ProductReview.query()
                .where({ reviewableType: 'MarketListing' })
                .whereIn('reviewableId', listingIds)
                .with('user')
                .orderBy({ id: 'desc' })
                .get()).all()
            : []

        const histogram = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<1 | 2 | 3 | 4 | 5, number>
        let ratingSum = 0
        const reviews = rows.map((review) => {
            const rating = Number(review.getAttribute('rating') ?? 0)
            if (rating >= 1 && rating <= 5) histogram[rating as 1 | 2 | 3 | 4 | 5] += 1
            ratingSum += rating
            const user = review.getAttribute('user')

            return {
                id: review.id,
                rating,
                body: review.getAttribute('body') ?? null,
                userName: (user?.getAttribute?.('name') as string) ?? null,
                productName: nameById.get(String(review.getAttribute('reviewableId'))) ?? null,
                createdAt: review.getAttribute('createdAt'),
            }
        })

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                reviews,
                ratingAverage: reviews.length ? ratingSum / reviews.length : 0,
                ratingCount: reviews.length,
                histogram,
            },
        }
    }

    private async listingIds (userId: string): Promise<string[]> {
        const listings = await MarketListing.query().where({ userId }).get()

        return listings.all().map(l => String(l.id))
    }
}
