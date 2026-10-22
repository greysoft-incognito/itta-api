import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'
import { planSummaryFromEntitlements } from 'src/app/support/features'

export default class ClientProfileResource extends Resource {
  async data() {
    const user = this.user
    const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

    return {
      id: this.id,
      userId: this.userId,
      role: 'client',
      fashionId: user?.getAttribute('fashionId')?.value ?? null,
      name: user?.getAttribute('name') ?? null,
      email: user?.getAttribute('email') ?? null,
      avatarUrl: await avatarUrlOf(this.resource),
      location: this.location ?? null,
      gender: this.gender ?? null,
      followerCount: Number(this.followerCount ?? 0),
      // Paid plan summary; `plusSubscriber` = on any paid client plan (kept for older clients).
      plan: planSummaryFromEntitlements(entitlements, 'client'),
      plusSubscriber: Boolean(planSummaryFromEntitlements(entitlements, 'client')),
      onboardingCompleted: Boolean(this.onboardingCompletedAt),
      onboardingCompletedAt: this.onboardingCompletedAt ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
