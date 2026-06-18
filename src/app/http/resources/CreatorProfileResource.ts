import { Resource } from 'resora'

export default class CreatorProfileResource extends Resource {
    data () {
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
            role: 'creator',
            fashionId: user?.getAttribute('fashionId')?.value ?? null,
            name: user?.getAttribute('name') ?? null,
            email: user?.getAttribute('email') ?? null,
            avatarUrl: this.avatarMedia?.url ?? null,
            location: this.location ?? null,
            specialisms: this.specialisms ?? [],
            creatorType: this.creatorType ?? null,
            bio: this.bio ?? null,
            startingPrice: this.startingPrice ?? null,
            rating: Number(this.rating ?? 0),
            reviewCount: Number(this.reviewCount ?? 0),
            completedJobs: completedJobs.length,
            avgTurnaroundDays: turnaroundDays.length
                ? turnaroundDays.reduce((total: number, days: number) => total + days, 0)
                    / turnaroundDays.length
                : 0,
            reliabilityScore: Number(this.reliabilityScore ?? 100),
            followerCount: Number(this.followerCount ?? 0),
            verified: Boolean(this.verified),
            proSubscriber: entitlements.some((item: any) => {
                return item.plan === 'creator_pro' && item.active
            }),
            onboardingCompleted: Boolean(this.onboardingCompletedAt),
            onboardingCompletedAt: this.onboardingCompletedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
