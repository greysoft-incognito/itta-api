import { Resource } from 'resora'

export default class PublicSellerProfileResource extends Resource {
    data () {
        const user = this.user
        const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

        return {
            id: this.id,
            username: this.username ?? null,
            role: 'seller',
            fashionId: user?.getAttribute('fashionId')?.value ?? null,
            name: user?.getAttribute('name') ?? null,
            businessName: this.businessName ?? null,
            avatarUrl: this.avatarMedia?.url ?? null,
            location: this.location ?? null,
            bio: this.bio ?? null,
            categories: this.categories ?? [],
            rating: Number(this.rating ?? 0),
            reviewCount: Number(this.reviewCount ?? 0),
            fulfilledCount: Number(this.fulfilledCount ?? 0),
            avgFulfilmentDays: Number(this.avgFulfilmentDays ?? 0),
            reliabilityScore: Number(this.reliabilityScore ?? 100),
            followerCount: Number(this.resource.getAttribute?.('followersCount') ?? this.followerCount ?? 0),
            following: Boolean(this.resource.getAttribute?.('following')),
            verified: Boolean(this.verified),
            proSubscriber: entitlements.some((item: any) => {
                return item.plan === 'seller_pro' && item.active
            }),
            createdAt: this.createdAt,
        }
    }
}
