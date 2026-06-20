import { Resource } from 'resora'

/** A user account summary for the admin directory. */
export default class AdminUserResource extends Resource {
    data () {
        return {
            id: this.id,
            name: this.resource.getAttribute('name'),
            email: this.email,
            role: this.role,
            avatarUrl: (this.resource.getAttribute('avatarUrl') ?? null) as string | null,
            suspendedAt: this.suspendedAt ?? null,
            suspensionReason: this.suspensionReason ?? null,
            createdAt: this.createdAt,
        }
    }
}
