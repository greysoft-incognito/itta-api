import { BaseController } from '@controllers/BaseController'
import { COMMISSION_ROLES, COMMISSION_SIDES, CommissionSide, PayoutPolicy, allCommissions, payoutPolicy, platformFeeBps, setCommissionBps, setPayoutPolicy, setPlatformFeeBps } from '@app/support/settings'
import { SellerPayout } from '@app/models/SellerPayout'
import SellerPayoutCollection from 'src/app/http/resources/SellerPayoutCollection'
import { RequestException, perPage } from '@arkstack/common'

/**
 * AdminPayoutController
 *
 * Operator visibility into seller payouts (reconciliation) and the tunable
 * marketplace platform fee. Host-gated + `refunds.manage` permission, like the
 * rest of the finance surface.
 */
export default class AdminPayoutController extends BaseController {
    /** GET /admin/payouts — all seller payouts, newest first, filterable by status. */
    async index () {
        const paginator = await SellerPayout.query()
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return new SellerPayoutCollection(paginator)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /admin/settings/platform-fee — the current marketplace fee (bps). */
    async platformFee () {
        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: { bps: await platformFeeBps() },
        }
    }

    /** PUT /admin/settings/platform-fee — set the marketplace fee (bps, 0–10000). */
    async setPlatformFee () {
        const data = await this.validate({ bps: ['required', 'integer', 'min:0', 'max:10000'] })
        const bps = await setPlatformFeeBps(Number(data.bps))

        return { status: 'success', message: 'Platform fee updated', code: 200, data: { bps } }
    }

    /** GET /admin/settings/commissions — the full per-account commission matrix. */
    async commissions () {
        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: { commissions: await allCommissions() },
        }
    }

    /**
     * PUT /admin/settings/commissions — update one or more commission cells.
     * Body: `{ rates: { "seller:sell": 1000, "client:buy": 250, ... } }`.
     */
    async setCommissions () {
        const rates = (this.body as { rates?: Record<string, unknown> }).rates
        if (!rates || typeof rates !== 'object') {
            throw new RequestException('`rates` must be an object of "role:side" → bps', 422)
        }

        for (const [cell, value] of Object.entries(rates)) {
            const [role, side] = cell.split(':') as [string, CommissionSide]
            if (!COMMISSION_ROLES.includes(role as never) || !COMMISSION_SIDES.includes(side)) {
                throw new RequestException(`Unknown commission cell "${cell}"`, 422)
            }
            const bps = Number(value)
            if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
                throw new RequestException(`"${cell}" must be an integer 0–10000 bps`, 422)
            }
            await setCommissionBps(role, side, bps)
        }

        return {
            status: 'success',
            message: 'Commissions updated',
            code: 200,
            data: { commissions: await allCommissions() },
        }
    }

    /** GET /admin/settings/payout-policy — the withdrawal fee/clearing/min policy. */
    async payoutPolicy () {
        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: { policy: await payoutPolicy() },
        }
    }

    /** PUT /admin/settings/payout-policy — update any of feeBps/feeThreshold/clearingDays/minAmount. */
    async setPayoutPolicy () {
        const data = await this.validate({
            feeBps: ['nullable', 'integer', 'min:0', 'max:10000'],
            feeThreshold: ['nullable', 'integer', 'min:0'],
            clearingDays: ['nullable', 'integer', 'min:0', 'max:30'],
            minAmount: ['nullable', 'integer', 'min:0'],
        })

        const patch: Partial<PayoutPolicy> = {}
        if (data.feeBps != null) patch.feeBps = Number(data.feeBps)
        if (data.feeThreshold != null) patch.feeThreshold = Number(data.feeThreshold)
        if (data.clearingDays != null) patch.clearingDays = Number(data.clearingDays)
        if (data.minAmount != null) patch.minAmount = Number(data.minAmount)

        return {
            status: 'success',
            message: 'Payout policy updated',
            code: 200,
            data: { policy: await setPayoutPolicy(patch) },
        }
    }
}
