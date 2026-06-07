import { Resource } from 'resora'

export default class ClientProfileResource extends Resource {
    data () {
        return {
            id: this.id,
            userId: this.userId,
            role: 'client',
            name: this.name || this.user?.getAttribute('name'),
            email: this.email,
            avatarUrl: this.avatarUrl ?? null,
            location: this.location ?? null,
            gender: this.gender ?? null,
            followerCount: Number(this.followerCount ?? 0),
            onboardingCompleted: Boolean(this.onboardingCompletedAt),
            onboardingCompletedAt: this.onboardingCompletedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
