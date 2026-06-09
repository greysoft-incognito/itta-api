import { Resource } from 'resora'

export default class ClientProfileResource extends Resource {
    data () {
        const user = this.user
        const entitlements = user?.getAttribute('entitlements')?.all?.() ?? []

        return {
            id: this.id,
            userId: this.userId,
            role: 'client',
            fashionId: user?.getAttribute('fashionId')?.value ?? null,
            name: user?.getAttribute('name') ?? null,
            email: user?.getAttribute('email') ?? null,
            avatarUrl: this.avatarMedia?.url ?? null,
            location: this.location ?? null,
            gender: this.gender ?? null,
            followerCount: Number(this.followerCount ?? 0),
            plusSubscriber: entitlements.some((item: any) => {
                return item.plan === 'itta_plus' && item.active
            }),
            onboardingCompleted: Boolean(this.onboardingCompletedAt),
            onboardingCompletedAt: this.onboardingCompletedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
