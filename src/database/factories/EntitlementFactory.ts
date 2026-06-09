import { Entitlement } from './../../app/models/Entitlement'
import { ModelFactory } from '@arkstack/database'

export class EntitlementFactory extends ModelFactory<Entitlement> {
    protected model = Entitlement

    protected definition () {
        return {
            plan: 'itta_plus' as never,
            audience: 'client' as never,
            status: 'active' as never,
            source: 'admin' as never,
            activatedAt: new Date(),
            expiresAt: null,
            revokedAt: null,
        }
    }
}
