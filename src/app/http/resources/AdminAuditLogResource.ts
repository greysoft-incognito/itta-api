import { Resource } from 'resora'

/** One admin-action audit entry. */
export default class AdminAuditLogResource extends Resource {
    data () {
        return {
            id: this.id,
            adminId: this.adminId ?? null,
            permission: this.permission ?? null,
            action: this.action,
            targetType: this.targetType ?? null,
            targetId: this.targetId ?? null,
            meta: (this.resource.getAttribute('meta') ?? null) as Record<string, unknown> | null,
            createdAt: this.createdAt,
        }
    }
}
