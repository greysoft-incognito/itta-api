import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'
import { planSummaryFromEntitlements } from 'src/app/support/features'

export default class PublicSellerProfileResource extends Resource {
  async data() {
    const user = this.user
    const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

    return {
      id: this.id,
      username: this.username ?? null,
      role: 'seller',
      fashionId: user?.getAttribute('fashionId')?.value ?? null,
      name: user?.getAttribute('name') ?? null,
      businessName: this.businessName ?? null,
      avatarUrl: await avatarUrlOf(this.resource),
      location: this.location ?? null,
      bio: this.bio ?? null,
      categories: this.categories ?? [],
      rating: Number(this.rating ?? 0),
      reviewCount: Number(this.reviewCount ?? 0),
      fulfilledCount: Number(this.fulfilledCount ?? 0),
      avgFulfilmentDays: Number(this.avgFulfilmentDays ?? 0),
      reliabilityScore: Number(this.reliabilityScore ?? 100),
      followerCount: Number(
        this.resource.getAttribute?.('followersCount') ?? this.followerCount ?? 0,
      ),
      following: Boolean(this.resource.getAttribute?.('following')),
      verified: Boolean(this.verified),
      // Paid plan summary; `proSubscriber` = the plan shows a badge (kept for older clients).
      plan: planSummaryFromEntitlements(entitlements, 'seller'),
      proSubscriber: Boolean(planSummaryFromEntitlements(entitlements, 'seller')?.badge),
      createdAt: this.createdAt,
    }
  }
}
