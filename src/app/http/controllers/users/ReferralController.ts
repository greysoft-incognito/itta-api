import { BaseController } from '@controllers/BaseController'
import { Referral } from '@app/models/Referral'
import ReferralCollection from '../../resources/ReferralCollection'
import { perPage } from '@arkstack/common'

/**
 * ReferralController
 *
 * The authenticated user's referral surface: their shareable code (their
 * Fashion ID), their attributed referrals, and aggregate stats. Attribution and
 * conversion happen server-side (at signup and on first paid order); this
 * controller is read-only.
 */
export default class ReferralController extends BaseController {
    /** GET /me/referrals — the user's attributed referrals, newest first. */
    async index () {
        const referrals = await Referral.query()
            .where({ referrerId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return new ReferralCollection(referrals)
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /me/referrals/stats — pending/converted counts and coins earned (DB aggregates). */
    async stats () {
        const referrerId = this.userId()
        const [pending, converted, coinsEarned] = await Promise.all([
            Referral.query().where({ referrerId, status: 'pending' }).count().then(Number),
            Referral.query().where({ referrerId, status: 'converted' }).count().then(Number),
            Referral.query().where({ referrerId }).sum('coinsAwarded').then(Number),
        ])

        return { status: 'success', message: 'OK', code: 200, data: { pending, converted, coinsEarned } }
    }

    /** GET /me/referrals/code — the user's shareable referral code (their Fashion ID). */
    async code () {
        const fashionId = await this.ctx.req.user!.fashionId().first()

        return { status: 'success', message: 'OK', code: 200, data: { code: fashionId?.getAttribute('value') ?? null } }
    }
    private userId (): string {
        return this.ctx.req.user!.id
    }
}
