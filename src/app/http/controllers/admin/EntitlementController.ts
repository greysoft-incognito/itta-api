import { grantEntitlement, revokeEntitlement } from '@app/support/entitlements'

import { BaseController } from '@controllers/BaseController'
import { EntitlementPlan } from '@app/models/Entitlement'
import EntitlementResource from 'src/app/http/resources/EntitlementResource'
import { GenericResource } from 'resora'
import { RequestException } from '@arkstack/common'
import { planCatalog } from '@app/support/features'
import { User } from '@app/models/User'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/EntitlementController
 *
 * Administratively grant/revoke plans (entitlements) — how the team gives a user
 * any paid plan, including ones sold with billing off (e.g. tailor Plus/Pro
 * during launch). Plans are admin-managed, so the grantable list is the active
 * paid plans in the catalog. Gated by `entitlements.manage`, host-gated, audited.
 */
export default class AdminEntitlementController extends BaseController {
  /** Grant a plan to a user (idempotent on an existing active entitlement). */
  async grant() {
    const user = await this.resolveUser()
    const data = await this.validate({
      plan: ['required', 'string'],
      expiresAt: ['nullable', 'string'],
    })

    // Any active paid plan; a role's default (Free) plan isn't granted.
    const grantable = (await planCatalog()).some(
      (plan) => !plan.isDefault && plan.entitlementPlan === String(data.plan),
    )

    if (!grantable) throw new RequestException('Unknown plan', 422)

    if (data.expiresAt && Number.isNaN(new Date(String(data.expiresAt)).getTime())) {
      throw new RequestException('expiresAt must be a date', 422)
    }

    const entitlement = await grantEntitlement(user.id, data.plan as EntitlementPlan, {
      expiresAt: data.expiresAt ?? null,
    })

    await recordAdminAction(this.ctx, {
      action: 'entitlement.grant',
      targetType: 'User',
      targetId: user.id,
      meta: { plan: data.plan, expiresAt: data.expiresAt ?? null },
    })

    return new EntitlementResource(entitlement)
      .additional({
        status: 'success',
        message: 'Entitlement granted',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** Revoke every active entitlement for a plan. */
  async revoke() {
    const user = await this.resolveUser()
    const plan = String(this.params.plan)
    const revoked = await revokeEntitlement(user.id, plan as EntitlementPlan)

    await recordAdminAction(this.ctx, {
      action: 'entitlement.revoke',
      targetType: 'User',
      targetId: user.id,
      meta: { plan, revoked },
    })

    return new GenericResource({ userId: user.id, plan, revoked }).additional({
      status: 'success',
      message: 'Entitlement revoked',
      code: 200,
    })
  }

  private resolveUser(): Promise<User> {
    return User.query().findOrFail(String(this.params.user))
  }
}
