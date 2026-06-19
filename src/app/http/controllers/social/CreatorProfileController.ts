import { BaseController } from '@controllers/BaseController'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Follow } from '@app/models/Follow'
import { OrderReview } from '@app/models/OrderReview'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { perPage } from '@arkstack/common'

export default class CreatorProfileController extends BaseController {
    async index () {
        const viewerId = this.ctx.req.user?.id

        const query = CreatorProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .withCount({
                'jobs as completedJobsCount': q => q.where({ status: 'completed' }),
            })
            .scope('withFollowStats', viewerId)
            .when(this.query.search, q => q.whereHas('user', uq => uq.whereFullText(['firstName', 'lastName'], String(this.query.search))))
            // `filter=top` ranks for discovery server-side (rating, then on-time
            // reliability, then review volume) so paginated clients get a stable
            // best-first order across pages — no client-side re-ranking/over-fetch.
            // Orders by real columns only — the `completedJobsCount` withCount alias
            // isn't a selectable column, so ordering by it errors at the SQL layer.
            .when(this.query.filter === 'top', q => {
                return q.orderBy({ rating: 'desc', reliabilityScore: 'desc', reviewCount: 'desc', id: 'asc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc', id: 'asc' })
            })

        return new PublicCreatorProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    // GET /creators/:creator — resolve by creator-profile id.
    async show () {
        return this.profileResponse({ id: String(this.params.creator) })
    }

    // GET /creators/handle/:handle — resolve by the public username handle.
    async showByHandle () {
        return this.profileResponse({ username: String(this.params.handle) })
    }

    private async profileResponse (where: Record<string, unknown>) {
        const viewerId = this.ctx.req.user?.id

        const profile = await CreatorProfile.query()
            .where(where)
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .scope('withFollowStats', viewerId)
            .firstOrFail()

        return new PublicCreatorProfileResource(profile).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** Public reputation stats and the 5→1 star rating breakdown. */
    async stats () {
        const profile = await CreatorProfile.query().findOrFail(String(this.params.creator))

        const followerCount = Number(
            await Follow.query().where({ followableType: 'CreatorProfile', followableId: profile.id }).count(),
        )
        const ratingBreakdown = await Promise.all(
            [5, 4, 3, 2, 1].map(rating =>
                OrderReview.query().where({ creatorId: profile.id, rating }).count().then(Number)),
        )

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                rating: Number(profile.rating ?? 0),
                reviewCount: Number(profile.reviewCount ?? 0),
                completedJobs: Number(profile.completedJobs ?? 0),
                avgTurnaroundDays: Number(profile.avgTurnaroundDays ?? 0),
                reliabilityScore: Number(profile.reliabilityScore ?? 0),
                followerCount,
                ratingBreakdown,
            },
        }
    }
}
