import { Resource } from 'resora'

export default class PublicClientProfileResource extends Resource {
    data () {
        const user = this.user
        const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

        return {
            id: this.id,
            role: 'client',
            fashionId: user?.getAttribute('fashionId')?.value ?? null,
            name: user?.getAttribute('name') ?? null,
            avatarUrl: this.avatarMedia?.url ?? null,
            location: this.location ?? null,
            followerCount: Number(this.resource.getAttribute?.('followersCount') ?? this.followerCount ?? 0),
            following: Boolean(this.resource.getAttribute?.('following')),
            plusSubscriber: entitlements.some((item: any) => {
                return item.plan === 'itta_plus' && item.active
            }),
            createdAt: this.createdAt,
        }
    }
}
