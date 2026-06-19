import { BaseController } from '@controllers/BaseController'
import { CoinAdjustment } from '@app/models/CoinAdjustment'
import CoinAdjustmentCollection from 'src/app/http/resources/CoinAdjustmentCollection'
import CoinAdjustmentResource from 'src/app/http/resources/CoinAdjustmentResource'
import { GamificationProfile } from '@app/support/gamification/types'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { adjustCoins } from '@app/support/gamification/engine'
import { gamificationRole, mutateProfile } from '@app/support/gamification/store'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'
import { sweepGamification } from '@app/support/gamification/sweep'

/**
 * Admin/GamificationController
 *
 * Administrative coin-ledger tools: manually credit/debit a user's gamification
 * balance (with a reason) and review the adjustment audit trail. The coin move
 * goes through the engine + per-user lock so the balance and ledger stay
 * consistent; this also writes an accountable audit row (who/why). Admin-gated in
 * `routes/admin.ts`.
 */
export default class AdminGamificationController extends BaseController {
    /** Credit (+) or debit (−) a user's coins; debits clamp at zero balance. */
    async adjustCoins () {
        const data = await this.validate({
            delta: ['required', 'integer'],
            reason: ['required', 'string', 'max:500'],
        })
        const delta = Number(data.delta)
        if (delta === 0) throw new RequestException('Adjustment must be non-zero', 422)

        const userId = String(this.params.user)
        const user = await User.query().find(userId)
        if (!user) throw new RequestException('User not found', 404)
        const reason = String(data.reason)
        let applied = 0
        let balanceAfter = 0

        // Capture the applied delta + resulting balance inside the lock for the audit.
        await mutateProfile(userId, gamificationRole(user.role), (profile: GamificationProfile) => {
            const result = adjustCoins(profile, delta, reason)
            applied = result.applied
            balanceAfter = result.profile.coins

            return result.profile
        })

        const record = await new CoinAdjustment().fill({
            userId, adminId: this.ctx.req.user!.id, delta, applied, balanceAfter, reason,
        }).save()
        await recordAdminAction(this.ctx, {
            action: 'gamification.adjust', targetType: 'User', targetId: userId,
            meta: { delta, applied, balanceAfter },
        })

        return new CoinAdjustmentResource(record).additional({ status: 'success', message: 'Coins adjusted', code: 201 })
            .response().setStatusCode(201)
    }

    /**
     * Scheduled maintenance sweep: expire boosts, reset rolled-over daily/weekly
     * quests, and recompute tiers across all profiles. Meant for an external cron.
     */
    async sweep () {
        const summary = await sweepGamification()
        await recordAdminAction(this.ctx, { action: 'gamification.sweep', meta: { ...summary } })

        return { status: 'success', message: 'Gamification sweep complete', code: 200, data: summary }
    }

    /** Adjustment audit trail, newest first; `?userId=` filters to one account. */
    async adjustments () {
        const query = CoinAdjustment.query()
            .when(this.query.userId, q => q.where({ userId: String(this.query.userId) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new CoinAdjustmentCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }
}
