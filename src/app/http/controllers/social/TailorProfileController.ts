import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import { placementLevelSql } from 'src/app/support/placement'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { View } from '@app/models/View'
import { FEATURE_KEYS, featureLevel } from 'src/app/support/features'
import { PlanLimitException } from 'src/app/support/PlanLimitException'
import { basicAnalytics, fullAnalytics } from 'src/app/support/tailor-analytics'
import { Follow } from '@app/models/Follow'
import { OrderReview } from '@app/models/OrderReview'
import PublicTailorProfileCollection from 'src/app/http/resources/PublicTailorProfileCollection'
import PublicTailorProfileResource from 'src/app/http/resources/PublicTailorProfileResource'
import TailorStatsResource from 'src/app/http/resources/TailorStatsResource'
import { RequestException, perPage } from '@arkstack/common'

export default class TailorProfileController extends BaseController {
  async index() {
    const viewerId = this.ctx.req.user?.id
    const placement = await placementLevelSql('tailor_profiles')

    const query = TailorProfile.query()
      .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
      .with({
        jobs: (q) => q.where({ status: 'completed' }),
      })
      .withCount({
        'jobs as completedJobsCount': (q) => q.where({ status: 'completed' }),
      })
      .scope('withFollowStats', viewerId)
      // Plan placement: upgraded tailors rank above others in every ordering.
      .addSelect(`${placement} as "placement"`)
      // `featured=1`: the homepage rail — tailors whose plan gives top placement (2+).
      .when(this.query.featured, (q) => q.whereRaw(`${placement} >= 2`))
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
          return q.orderBy([
            { placement: 'desc' },
            { rating: 'desc' },
            { reliabilityScore: 'desc' },
            { reviewCount: 'desc' },
            { id: 'asc' },
          ] as never)
        },
        (q) => {
          return q.orderBy([{ placement: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] as never)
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

    // Profile views feed the tailor's analytics; the owner's own visits don't count.
    if (viewerId !== profile.userId) {
      await new View()
        .fill({ userId: viewerId ?? null, viewableType: 'TailorProfile', viewableId: profile.id })
        .save()
    }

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

  /**
   * GET /me/tailor/analytics — the tailor's analytics, by plan level: level 1
   * (basic) is views, conversion and monthly earnings; level 2 adds the full
   * suite. `days` sets the basic period (7–365, default 30).
   */
  async analytics() {
    const profile = await this.activeTailorProfile()

    if (!profile) throw new RequestException('No tailor profile', 404)

    const level = await featureLevel(profile.userId, FEATURE_KEYS.ANALYTICS, 'tailor')

    if (level < 1) {
      throw new PlanLimitException(
        'Analytics are included in upgraded plans.',
        FEATURE_KEYS.ANALYTICS,
        0,
      )
    }

    const days = Math.min(365, Math.max(7, Number(this.query.days) || 30))

    return new GenericResource({
      level: Number.isFinite(level) ? level : 2,
      basic: await basicAnalytics(profile, days),
      full: level >= 2 ? await fullAnalytics(profile) : null,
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

    return new GenericResource({
      rating: Number(profile.rating ?? 0),
      reviewCount: Number(profile.reviewCount ?? 0),
      completedJobs: Number(profile.completedJobs ?? 0),
      avgTurnaroundDays: Number(profile.avgTurnaroundDays ?? 0),
      reliabilityScore: Number(profile.reliabilityScore ?? 0),
      followerCount,
      ratingBreakdown,
    }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }
}
