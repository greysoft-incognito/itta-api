import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'
import { planSummaryFromEntitlements } from 'src/app/support/features'

export default class PublicTailorProfileResource extends Resource {
  async data() {
    const user = this.user
    const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []
    const completedJobs = this.jobs?.all?.() ?? []
    const turnaroundDays = completedJobs
      .map((job: any) => job.durationDays)
      .filter((days: unknown): days is number => typeof days === 'number')

    return {
      id: this.id,
      username: this.username ?? null,
      role: 'tailor',
      fashionId: user?.getAttribute('fashionId')?.value ?? null,
      name: user?.getAttribute('name') ?? null,
      avatarUrl: await avatarUrlOf(this.resource),
      location: this.location ?? null,
      specialisms: this.specialisms ?? [],
      bio: this.bio ?? null,
      startingPrice: this.startingPrice ?? null,
      rating: Number(this.rating ?? 0),
      reviewCount: Number(this.reviewCount ?? 0),
      completedJobs: completedJobs.length,
      avgTurnaroundDays: turnaroundDays.length
        ? turnaroundDays.reduce((total: number, days: number) => total + days, 0) /
          turnaroundDays.length
        : 0,
      reliabilityScore: Number(this.reliabilityScore ?? 100),
      followerCount: Number(
        this.resource.getAttribute?.('followersCount') ?? this.followerCount ?? 0,
      ),
      following: Boolean(this.resource.getAttribute?.('following')),
      verified: Boolean(this.verified),
      // Paid plan summary; `proSubscriber` = the plan shows a badge (kept for older clients).
      plan: planSummaryFromEntitlements(entitlements, 'tailor'),
      proSubscriber: Boolean(planSummaryFromEntitlements(entitlements, 'tailor')?.badge),
      createdAt: this.createdAt,
    }
  }
}
