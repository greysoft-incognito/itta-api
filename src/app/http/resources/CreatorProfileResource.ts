import { Resource } from 'resora'

export default class CreatorProfileResource extends Resource {
    data () {
        return {
            id: this.id,
            userId: this.userId,
            role: 'creator',
            name: this.name || this.user?.getAttribute('name'),
            email: this.email,
            avatarUrl: this.avatarUrl ?? null,
            location: this.location ?? null,
            specialisms: this.specialisms ?? [],
            bio: this.bio ?? null,
            startingPrice: this.startingPrice ?? null,
            rating: Number(this.rating ?? 0),
            reviewCount: Number(this.reviewCount ?? 0),
            completedJobs: Number(this.completedJobs ?? 0),
            avgTurnaroundDays: Number(this.avgTurnaroundDays ?? 0),
            reliabilityScore: Number(this.reliabilityScore ?? 100),
            followerCount: Number(this.followerCount ?? 0),
            verified: Boolean(this.verified),
            onboardingCompleted: Boolean(this.onboardingCompletedAt),
            onboardingCompletedAt: this.onboardingCompletedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
