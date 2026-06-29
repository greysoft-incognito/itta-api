import { BaseController } from '@controllers/BaseController'
import { listBanks } from '@app/support/paystack'

/**
 * BankController
 *
 * Reference list of supported Nigerian banks (name + transfer code) for
 * payout-account setup, proxied from Paystack and cached server-side. Used by
 * both the tailor and seller payout flows.
 */
export default class BankController extends BaseController {
    /** GET /banks — supported banks for payout-account setup. */
    async index () {
        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: await listBanks(),
        }
    }
}
