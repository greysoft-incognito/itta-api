import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'
import { planSummaryFromEntitlements } from 'src/app/support/features'

export default class TailorProfileResource extends Resource {
  async data() {
    const user = this.user
    const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []
    const completedJobs = this.jobs?.all?.() ?? []
    const turnaroundDays = completedJobs
      .map((job: any) => job.durationDays)
      .filter((days: unknown): days is number => typeof days === 'number')

    return {
      id: this.id,
      userId: this.userId,
      username: this.username ?? null,
      role: 'tailor',
      fashionId: user?.getAttribute('fashionId')?.value ?? null,
      name: user?.getAttribute('name') ?? null,
      email: user?.getAttribute('email') ?? null,
      avatarUrl: await avatarUrlOf(this.resource),
      location: this.location ?? null,
      specialisms: this.specialisms ?? [],
      tailorType: this.tailorType ?? null,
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
      followerCount: Number(this.followerCount ?? 0),
      verified: Boolean(this.verified),
      // Paid plan summary; `proSubscriber` = the plan shows a badge (kept for older clients).
      plan: planSummaryFromEntitlements(entitlements, 'tailor'),
      proSubscriber: Boolean(planSummaryFromEntitlements(entitlements, 'tailor')?.badge),
      onboardingCompleted: Boolean(this.onboardingCompletedAt),
      onboardingCompletedAt: this.onboardingCompletedAt ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
