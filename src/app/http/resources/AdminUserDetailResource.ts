import { Resource } from 'resora'

/** Full account detail for the admin user view (profile + entitlements set by the controller). */
export default class AdminUserDetailResource extends Resource {
    data () {
        return {
            id: this.id,
            name: this.resource.getAttribute('name'),
            email: this.email,
            role: this.role,
            suspendedAt: this.suspendedAt ?? null,
            suspensionReason: this.suspensionReason ?? null,
            createdAt: this.createdAt,
            phone: this.phone ?? null,
            emailVerifiedAt: this.emailVerifiedAt ?? null,
            phoneVerifiedAt: this.phoneVerifiedAt ?? null,
            profileId: (this.resource.getAttribute('profileId') ?? null) as string | null,
            entitlements: (this.resource.getAttribute('entitlements') ?? []) as unknown[],
        }
    }
}
