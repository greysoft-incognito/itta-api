import { Model } from 'arkormx'
import { User } from './User'
import { EntitlementFactory } from 'src/database/factories/EntitlementFactory'

export type EntitlementPlan = 'itta_plus' | 'creator_pro'

export class Entitlement extends Model {
    declare id: string
    declare userId: string
    declare active: boolean
    declare plan: EntitlementPlan
    declare audience: 'client' | 'creator'
    declare status: 'active' | 'expired' | 'revoked'
    declare source: 'admin' | 'billing' | 'promotion'
    declare activatedAt: Date
    declare expiresAt: Date | null
    declare revokedAt: Date | null
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'entitlements'
    protected static factoryClass = EntitlementFactory

    protected static override columns = {
        userId: 'user_id',
        activatedAt: 'activated_at',
        expiresAt: 'expires_at',
        revokedAt: 'revoked_at',
    }

    protected override casts = {
        active: 'boolean',
    } as const

    protected static override boot () {
        this.addGlobalScope('active', (query) => {
            const now = new Date().toISOString()
            query.addSelect(
                `status = 'active' AND "revoked_at" IS NULL AND ("expires_at" IS NULL OR "expires_at" > '${now}') as active`,
            )
        })

        this.created((model: Entitlement) => {
            model.setAttribute('active',
                model.status === 'active' &&
                model.revokedAt == null &&
                (model.expiresAt == null || model.expiresAt > new Date())
            )
        })
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}
