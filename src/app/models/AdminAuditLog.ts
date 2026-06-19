import { CastMap, Model } from 'arkormx'

import { User } from './User'

/**
 * AdminAuditLog
 *
 * One mutating admin action: the acting admin, the permission it required, the
 * action label, the target (loose polymorphic reference), and a meta blob.
 */
export class AdminAuditLog extends Model {
    protected static table = 'admin_audit_logs'

    declare id: string
    declare adminId?: string | null
    declare permission?: string | null
    declare action: string
    declare targetType?: string | null
    declare targetId?: string | null
    declare meta?: Record<string, unknown> | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        adminId: 'admin_id',
        targetType: 'target_type',
        targetId: 'target_id',
    }

    protected override casts: CastMap = {
        meta: 'json',
    }

    admin () {
        return this.belongsTo(User, 'adminId', 'id')
    }
}
