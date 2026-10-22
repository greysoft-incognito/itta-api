import { BaseController } from '@controllers/BaseController'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Follow } from '@app/models/Follow'
import { OrderReview } from '@app/models/OrderReview'
import PublicTailorProfileCollection from 'src/app/http/resources/PublicTailorProfileCollection'
import PublicTailorProfileResource from 'src/app/http/resources/PublicTailorProfileResource'
import TailorStatsResource from 'src/app/http/resources/TailorStatsResource'
import { RequestException, perPage } from '@arkstack/common'

export default class TailorProfileController extends BaseController {
  async index() {
    const viewerId = this.ctx.req.user?.id

    const query = TailorProfile.query()
      .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
      .with({
        jobs: (q) => q.where({ status: 'completed' }),
      })
      .withCount({
        'jobs as completedJobsCount': (q) => q.where({ status: 'completed' }),
      })
      .scope('withFollowStats', viewerId)
      .when(this.query.search, (q) =>
        q.whereHas('user', (uq) =>
          uq.whereFullText(['firstName', 'lastName'], String(this.query.search)),
        ),
      )
      // `filter=top` ranks for discovery server-side (rating, then on-time
      // reliability, then review volume) so paginated clients get a stable
      // best-first order across pages — no client-side re-ranking/over-fetch.
      // Orders by real columns only — the `completedJobsCount` withCount alias
      // isn't a selectable column, so ordering by it errors at the SQL layer.
      .when(
        this.query.filter === 'top',
        (q) => {
          return q.orderBy({
            rating: 'desc',
            reliabilityScore: 'desc',
            reviewCount: 'desc',
            id: 'asc',
          })
        },
        (q) => {
          return q.orderBy({ createdAt: 'asc', id: 'asc' })
        },
      )

    return new PublicTailorProfileCollection(await query.paginate(perPage(this.query))).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  // GET /tailors/:tailor — resolve by tailor-profile id.
  async show() {
    return this.profileResponse({ id: String(this.params.tailor) })
  }

  // GET /tailors/handle/:handle — resolve by the public username handle.
  async showByHandle() {
    return this.profileResponse({ username: String(this.params.handle) })
  }

  private async profileResponse(where: Record<string, unknown>) {
    const viewerId = this.ctx.req.user?.id

    const profile = await TailorProfile.query()
      .where(where)
      .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
      .with({
        jobs: (q) => q.where({ status: 'completed' }),
      })
      .scope('withFollowStats', viewerId)
      .firstOrFail()

    return new PublicTailorProfileResource(profile).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /me/tailor/stats — the signed-in tailor's own dashboard numbers, counted
   * in the database (no client-side tallying over capped pages). User-level
   * counts (inbox, listings) belong to the profile's owner, so a curator managing
   * the profile sees the owner's numbers.
   */
  async myStats() {
    const profile = await this.activeTailorProfile()

    if (!profile) throw new RequestException('No tailor profile', 404)

    const owner = await profile.user().getResults()

    if (!owner) throw new RequestException('No tailor profile', 404)

    const [activeJobs, newRequests, designCount, catalogCount, followerCount] = await Promise.all([
      profile.jobs().where({ status: 'active' }).count(),
      owner
        .receivedSewRequests()
        .where({ status: 'pending' })
        .whereNull('providerRepliedAt')
        .count(),
      owner.designs().count(),
      owner.catalogs().count(),
      profile.followers().count(),
    ])

    return new TailorStatsResource({
      activeJobs,
      newRequests,
      designCount,
      catalogCount,
      followerCount,
      rating: profile.rating,
      reviewCount: profile.reviewCount,
      reliabilityScore: profile.reliabilityScore,
    }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Public reputation stats and the 5→1 star rating breakdown. */
  async stats() {
    const profile = await TailorProfile.query().findOrFail(String(this.params.tailor))

    const followerCount = Number(
      await Follow.query()
        .where({ followableType: 'TailorProfile', followableId: profile.id })
        .count(),
    )
    const ratingBreakdown = await Promise.all(
      [5, 4, 3, 2, 1].map((rating) =>
        OrderReview.query().where({ providerId: profile.id, rating }).count().then(Number),
      ),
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
