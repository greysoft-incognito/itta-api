import { Resource } from 'resora'

/**
 * AccountProfileResource
 */
export default class AccountProfileResource extends Resource {
    /**
     * Transform the resource into a plain JavaScript object.
     *
     * @memberof AccountProfileResource
     */
    data () {
        // The owning controller stamps `role` on the profile (profiles have no role column).
        const role = this.role
        const base = {
            role,
            id: this.id,
            name: `${this.user.firstName} ${this.user.lastName}`.trim(),
            location: this.location ?? null,
            onboardingCompleted: !!this.onboardingCompletedAt,
        }

        if (role === 'tailor') {
            return {
                ...base,
                specialisms: this.specialisms ?? [],
                bio: this.bio ?? null,
                startingPrice: this.startingPrice ?? null,
                rating: Number(this.rating ?? 0),
                verified: !!this.verified,
            }
        }

        if (role === 'seller') {
            return {
                ...base,
                businessName: this.businessName ?? null,
                bio: this.bio ?? null,
                categories: this.categories ?? [],
                rating: Number(this.rating ?? 0),
                verified: !!this.verified,
            }
        }

        return base
    }
}
