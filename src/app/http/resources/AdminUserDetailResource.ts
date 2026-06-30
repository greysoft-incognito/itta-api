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
            avatarUrl: (this.resource.getAttribute('avatarUrl') ?? null) as string | null,
            phone: this.phone ?? null,
            emailVerifiedAt: this.emailVerifiedAt ?? null,
            phoneVerifiedAt: this.phoneVerifiedAt ?? null,
            profileId: (this.resource.getAttribute('profileId') ?? null) as string | null,
            // Curator status + the delegation code (admins may relay it). The code
            // is otherwise hidden from serialization; surfaced here deliberately.
            isCurator: Boolean(this.resource.getAttribute('isCurator')),
            curationCode: (this.resource.getAttribute('curationCode') ?? null) as string | null,
            accounts: (this.resource.getAttribute('accounts') ?? []) as unknown[],
            entitlements: (this.resource.getAttribute('entitlements') ?? []) as unknown[],
            supportTickets: (this.resource.getAttribute('supportTickets') ?? []) as unknown[],
            disputes: (this.resource.getAttribute('disputes') ?? []) as unknown[],
        }
    }
}
