import { BaseController } from '@controllers/BaseController'
import { SellerPayout } from '@app/models/SellerPayout'
import SellerPayoutCollection from 'src/app/http/resources/SellerPayoutCollection'
import { platformFeeBps, setPlatformFeeBps } from '@app/support/settings'
import { perPage } from '@arkstack/common'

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
}
