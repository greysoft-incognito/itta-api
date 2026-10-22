import {
  computeSellerBalance,
  sellerPayoutAccountSummary,
  requestPayout,
  setPayoutAccount,
} from '@app/support/seller-payouts'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import { SellerPayout } from '@app/models/SellerPayout'
import SellerPayoutCollection from '../../resources/SellerPayoutCollection'
import SellerPayoutResource from '../../resources/SellerPayoutResource'
import { perPage } from '@arkstack/common'

/**
 * SellerPayoutController
 *
 * The seller's earnings surface: available/pending balance, payout (withdrawal)
 * history and requests, and the one-time payout-account setup that creates their
 * Paystack transfer recipient. All scoped to the authenticated seller.
 */
export default class SellerPayoutController extends BaseController {
  /** GET /me/seller/balance — available, pending-clearance, lifetime. */
  async balance() {
    return new GenericResource({
      ...(await computeSellerBalance(this.userId())),
      payoutAccount: await sellerPayoutAccountSummary(this.userId()),
    }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/seller/payouts — withdrawal history, newest first. */
  async index() {
    const paginator = await SellerPayout.query()
      .where({ sellerId: this.userId() })
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new SellerPayoutCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /me/seller/payouts — request a withdrawal of the given amount. */
  async request() {
    await this.assertKycTier(2, 'Verify your address to withdraw payouts.')
    const data = await this.validate({ amount: ['required', 'integer', 'min:1'] })
    const payout = await requestPayout(this.userId(), Number(data.amount))

    return new SellerPayoutResource(payout)
      .additional({
        status: 'success',
        message: 'Payout requested',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** POST /me/seller/payout-account — set bank details + create the Paystack recipient. */
  async setAccount() {
    const data = await this.validate({
      bankCode: ['required', 'string'],
      accountNumber: ['required', 'string'],
      accountName: ['required', 'string'],
    })

    const profile = await setPayoutAccount(this.userId(), {
      bankCode: String(data.bankCode),
      accountNumber: String(data.accountNumber),
      accountName: String(data.accountName),
    })

    return new GenericResource({
      bankCode: profile.bankCode,
      accountName: profile.accountName,
      accountNumber: `••••${String(profile.accountNumber ?? '').slice(-4)}`,
      recipientSet: Boolean(profile.paystackRecipientCode),
    }).additional({
      status: 'success',
      message: 'Payout account saved',
      code: 200,
    })
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}
