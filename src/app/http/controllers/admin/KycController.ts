import { BaseController } from '@controllers/BaseController'
import { KycProfile } from '@app/models/KycProfile'
import { RequestException } from '@arkstack/common'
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
    async index () {
        const paginator = await KycProfile.query()
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ submittedAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return {
            status: 'success', message: 'OK', code: 200,
            data: paginator.data.all().map(kyc => this.row(kyc)),
            meta: paginator.meta,
        }
    }

    /** Full submission detail (includes the PII the operator reviews). */
    async show () {
        const kyc = await this.resolve()

        return { status: 'success', message: 'OK', code: 200, data: this.row(kyc, true) }
    }

    /** Approve to a tier (defaults to the level the submission reached). */
    async approve () {
        const kyc = await this.resolve()
        const data = await this.validate({ tier: ['nullable', 'integer', 'in:1,2'] })
        const tier = data.tier != null ? Number(data.tier) : (kyc.bvn ? 2 : 1)

        await kyc.fill({
            tier: tier as never, status: 'verified', ninStatus: 'verified',
            verifiedAt: new Date().toISOString(), rejectionReason: null,
        }).save()
        await recordAdminAction(this.ctx, { action: 'kyc.approve', targetType: 'KycProfile', targetId: kyc.id, meta: { tier } })

        return { status: 'success', message: 'KYC approved', code: 200, data: this.row(kyc, true) }
    }

    /** Reject the submission with a reason (prior verified tier is left intact). */
    async reject () {
        const kyc = await this.resolve()
        const { reason } = await this.validate({ reason: ['required', 'string', 'max:500'] })

        await kyc.fill({ status: 'rejected', rejectionReason: String(reason), verifiedAt: null }).save()
        await recordAdminAction(this.ctx, { action: 'kyc.reject', targetType: 'KycProfile', targetId: kyc.id, meta: { reason } })

        return { status: 'success', message: 'KYC rejected', code: 200, data: this.row(kyc, true) }
    }

    private row (kyc: KycProfile, full = false) {
        const base = {
            id: kyc.id,
            ownerType: kyc.ownerType,
            ownerId: kyc.ownerId,
            tier: kyc.tier,
            status: kyc.status,
            legalName: kyc.legalName ?? null,
            submittedAt: kyc.submittedAt ?? null,
            verifiedAt: kyc.verifiedAt ?? null,
            rejectionReason: kyc.rejectionReason ?? null,
        }
        if (!full) return base

        return {
            ...base,
            nin: kyc.nin ?? null,
            ninStatus: kyc.ninStatus ?? null,
            phone: kyc.phone ?? null,
            bvn: kyc.bvn ?? null,
            businessAddress: kyc.businessAddress ?? null,
            city: kyc.city ?? null,
            state: kyc.state ?? null,
            selfieUrl: kyc.selfieUrl ?? null,
        }
    }

    private async resolve (): Promise<KycProfile> {
        const kyc = await KycProfile.query().find(String(this.params.kyc))
        if (!kyc) throw new RequestException('KYC submission not found', 404)

        return kyc
    }
}
