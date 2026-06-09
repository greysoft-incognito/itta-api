import { Resource } from 'resora'

export default class EntitlementResource extends Resource {
    data () {
        return {
            id: this.id,
            plan: this.plan,
            audience: this.audience,
            status: this.status,
            source: this.source,
            active: this.active,
            activatedAt: this.activatedAt,
            expiresAt: this.expiresAt ?? null,
            revokedAt: this.revokedAt ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
