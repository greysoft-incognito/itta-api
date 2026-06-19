import { BaseController } from '@controllers/BaseController'
import { EntitlementPlan } from '@app/models/Entitlement'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { grantEntitlement, revokeEntitlement } from '@app/support/entitlements'
import { recordAdminAction } from '@app/support/admin-audit'

const PLANS = ['itta_plus', 'creator_pro']

/**
 * Admin/EntitlementController
 *
 * Administratively grant/revoke subscription entitlements (Itta Plus / Creator
 * Pro) — the operator surface for what Phase 1 left as "initially administrative"
 * activation. Gated by `entitlements.manage`, host-gated, audited.
 */
export default class AdminEntitlementController extends BaseController {
    /** Grant a plan to a user (idempotent on an existing active entitlement). */
    async grant () {
        const user = await this.resolveUser()
        const data = await this.validate({
            plan: ['required', `in:${PLANS.join(',')}`],
            expiresAt: ['nullable', 'string'],
        })

        const entitlement = await grantEntitlement(user.id, data.plan as EntitlementPlan, { expiresAt: data.expiresAt ?? null })
        await recordAdminAction(this.ctx, {
            action: 'entitlement.grant', targetType: 'User', targetId: user.id,
            meta: { plan: data.plan, expiresAt: data.expiresAt ?? null },
        })

        return {
            status: 'success', message: 'Entitlement granted', code: 201,
            data: {
                id: entitlement.id, plan: entitlement.plan, audience: entitlement.audience,
                status: entitlement.getAttribute('status'), active: Boolean(entitlement.getAttribute('active')),
                expiresAt: entitlement.expiresAt ?? null,
            },
        }
    }

    /** Revoke every active entitlement for a plan. */
    async revoke () {
        const user = await this.resolveUser()
        const plan = String(this.params.plan)
        if (!PLANS.includes(plan)) throw new RequestException('Unknown plan', 422)

        const revoked = await revokeEntitlement(user.id, plan as EntitlementPlan)
        await recordAdminAction(this.ctx, {
            action: 'entitlement.revoke', targetType: 'User', targetId: user.id, meta: { plan, revoked },
        })

        return { status: 'success', message: 'Entitlement revoked', code: 200, data: { userId: user.id, plan, revoked } }
    }

    private async resolveUser (): Promise<User> {
        const user = await User.query().find(String(this.params.user))
        if (!user) throw new RequestException('User not found', 404)

        return user
    }
}
