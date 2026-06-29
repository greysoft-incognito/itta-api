import { BaseController } from '@controllers/BaseController'
import { TailorPayout } from '@app/models/TailorPayout'
import TailorPayoutCollection from '../../resources/TailorPayoutCollection'
import TailorPayoutResource from '../../resources/TailorPayoutResource'
import { computeTailorBalance, payoutAccountSummary, requestPayout, setPayoutAccount } from '@app/support/tailor-payouts'
import { payoutPolicy } from '@app/support/settings'
import { RequestException, perPage } from '@arkstack/common'

/**
 * TailorPayoutController
 *
 * The tailor's earnings surface: available/pending balance, payout (withdrawal)
 * history and requests, and the one-time payout-account setup that creates their
 * Paystack transfer recipient. All scoped to the authenticated tailor. Parity
 * with {@link SellerPayoutController} (Phase 14D).
 */
export default class TailorPayoutController extends BaseController {
    /** GET /me/tailor/balance — available, pending-clearance, lifetime + payout account. */
    async balance () {
        const balance = await computeTailorBalance(this.userId(), this.activeProfileId())
        const payoutAccount = await payoutAccountSummary(this.userId(), this.activeProfileId())
        const policy = await payoutPolicy()

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: { ...balance, payoutAccount, policy },
        }
    }

    /** GET /me/tailor/payouts — withdrawal history, newest first. */
    async index () {
        const paginator = await TailorPayout.query()
            .where({ tailorId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return new TailorPayoutCollection(paginator)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** POST /me/tailor/payouts — request a withdrawal of the given amount. */
    async request () {
        this.assertNotCurator()
        const data = await this.validate({ amount: ['required', 'integer', 'min:1'] })
        const payout = await requestPayout(this.userId(), Number(data.amount), this.activeProfileId())

        return new TailorPayoutResource(payout)
            .additional({ status: 'success', message: 'Payout requested', code: 201 })
            .response().setStatusCode(201)
    }

    /** POST /me/tailor/payout-account — set bank details + create the Paystack recipient. */
    async setAccount () {
        this.assertNotCurator()
        const data = await this.validate({
            bankCode: ['required', 'string'],
            accountNumber: ['required', 'string'],
            accountName: ['required', 'string'],
        })

        const profile = await setPayoutAccount(this.userId(), {
            bankCode: String(data.bankCode),
            accountNumber: String(data.accountNumber),
            accountName: String(data.accountName),
        }, this.activeProfileId())

        return {
            status: 'success',
            message: 'Payout account saved',
            code: 200,
            data: {
                bankCode: profile.bankCode,
                accountName: profile.accountName,
                accountNumber: `••••${String(profile.accountNumber ?? '').slice(-4)}`,
                recipientSet: Boolean(profile.paystackRecipientCode),
            },
        }
    }

    /**
     * A curator runs tailor profiles on their owners' behalf but does not collect
     * their money — payout requests and payout-account setup are theirs to make,
     * not the curator's. Balance stays viewable for management.
     */
    private assertNotCurator (): void {
        const isCurator = Boolean((this.ctx.req.user as { getAttribute?: (k: string) => unknown })?.getAttribute?.('isCurator'))
        if (isCurator) {
            throw new RequestException('Curators manage tailor profiles but do not receive their payouts', 403)
        }
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
