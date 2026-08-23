import AdminKycCollection from 'src/app/http/resources/AdminKycCollection'
import AdminKycDetailResource from 'src/app/http/resources/AdminKycDetailResource'
import { BaseController } from '@controllers/BaseController'
import { KycProfile } from '@app/models/KycProfile'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/KycController
 *
 * KYC review queue: list submissions (filter by status), inspect one, and
 * approve/reject — the operator decision behind the demo/auto verifier (active
 * when `KYC_AUTO_VERIFY=false` routes submissions to `pending`). Gated by
 * `kyc.review`, host-gated, audited.
 */
export default class AdminKycController extends BaseController {
  /** Submissions, newest first; `?status=pending|verified|rejected|unverified`. */
  async index() {
    const paginator = await KycProfile.query()
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ submittedAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new AdminKycCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Full submission detail (includes the PII the operator reviews). */
  async show() {
    return this.respond(await this.resolve(), 'OK')
  }

  /** Approve to a tier (defaults to the level the submission reached). */
  async approve() {
    const kyc = await this.resolve()
    const data = await this.validate({ tier: ['nullable', 'integer', 'in:1,2'] })
    const tier = data.tier != null ? Number(data.tier) : kyc.bvn ? 2 : 1

    await kyc
      .fill({
        tier: tier as never,
        status: 'verified',
        ninStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        rejectionReason: null,
      })
      .save()
    await recordAdminAction(this.ctx, {
      action: 'kyc.approve',
      targetType: 'KycProfile',
      targetId: kyc.id,
      meta: { tier },
    })

    return this.respond(kyc, 'KYC approved')
  }

  /** Reject the submission with a reason (prior verified tier is left intact). */
  async reject() {
    const kyc = await this.resolve()
    const { reason } = await this.validate({ reason: ['required', 'string', 'max:500'] })

    await kyc.fill({ status: 'rejected', rejectionReason: String(reason), verifiedAt: null }).save()
    await recordAdminAction(this.ctx, {
      action: 'kyc.reject',
      targetType: 'KycProfile',
      targetId: kyc.id,
      meta: { reason },
    })

    return this.respond(kyc, 'KYC rejected')
  }

  private respond(kyc: KycProfile, message: string) {
    return new AdminKycDetailResource(kyc).additional({
      status: 'success',
      message,
      code: 200,
    })
  }

  private resolve(): Promise<KycProfile> {
    return KycProfile.query().findOrFail(String(this.params.kyc))
  }
}
