import { executeScheduledDeletions, expireOldExports, processDataExports } from 'src/app/support/account-maintenance'

import { BaseController } from '@controllers/BaseController'
import { expirePendingReferrals } from 'src/app/support/referrals'
import { recordAdminAction } from 'src/app/support/admin-audit'
import { sweepMedia } from 'src/app/support/media'
import { sweepOrders } from 'src/app/support/order-sweep'
import { sweepSubscriptions } from 'src/app/support/subscription-sweep'

/**
 * MaintenanceController
 *
 * Admin-triggered maintenance. Each sweep is idempotent and meant to be called
 * on a schedule (e.g. an external cron POSTing to these endpoints) to keep
 * derived state fresh and run deferred account/referral lifecycle work.
 */
export default class MaintenanceController extends BaseController {
    async sweepOrders () {
        const summary = await sweepOrders()
        await recordAdminAction(this.ctx, { action: 'sweep.orders', meta: { ...summary } })

        return {
            status: 'success',
            message: 'Order sweep complete',
            code: 200,
            data: summary,
        }
    }

    /** Generate exports, purge due deletions, apply export retention and referral expiry. */
    async sweepAccounts () {
        const exportsGenerated = await processDataExports()
        const deletionsExecuted = await executeScheduledDeletions()
        const exportsExpired = await expireOldExports()
        const referralsExpired = await expirePendingReferrals()
        const summary = { exportsGenerated, deletionsExecuted, exportsExpired, referralsExpired }
        await recordAdminAction(this.ctx, { action: 'sweep.accounts', meta: summary })

        return {
            status: 'success',
            message: 'Account maintenance complete',
            code: 200,
            data: summary,
        }
    }

    /** Renew due subscriptions off-session, expire non-renewing ones, send reminders. */
    async sweepSubscriptions () {
        const summary = await sweepSubscriptions()
        await recordAdminAction(this.ctx, { action: 'sweep.subscriptions', meta: { ...summary } })

        return {
            status: 'success',
            message: 'Subscription sweep complete',
            code: 200,
            data: summary,
        }
    }

    /** GC uploaded media that was never attached to a resource. */
    async sweepMedia () {
        const summary = await sweepMedia()
        await recordAdminAction(this.ctx, { action: 'sweep.media', meta: { ...summary } })

        return {
            status: 'success',
            message: 'Media sweep complete',
            code: 200,
            data: summary,
        }
    }
}
