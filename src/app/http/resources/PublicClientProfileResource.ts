import { Resource } from 'resora'
import { avatarUrlOf } from 'src/app/support/media'
import { planSummaryFromEntitlements } from 'src/app/support/features'

export default class PublicClientProfileResource extends Resource {
  async data() {
    const user = this.user
    const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

    return {
      // The client's user id — the canonical id content references (clientId)
      // and what /clients/:id + follow resolve by.
      id: this.userId,
      role: 'client',
      fashionId: user?.getAttribute('fashionId')?.value ?? null,
      name: user?.getAttribute('name') ?? null,
      avatarUrl: await avatarUrlOf(this.resource),
      location: this.location ?? null,
      followerCount: Number(
        this.resource.getAttribute?.('followersCount') ?? this.followerCount ?? 0,
      ),
      following: Boolean(this.resource.getAttribute?.('following')),
      // Paid plan summary; `plusSubscriber` = on any paid client plan (kept for older clients).
      plan: planSummaryFromEntitlements(entitlements, 'client'),
      plusSubscriber: Boolean(planSummaryFromEntitlements(entitlements, 'client')),
      createdAt: this.createdAt,
    }
  }
}
