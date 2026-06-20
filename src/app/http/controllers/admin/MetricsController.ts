import { AdminAuditLog } from '@app/models/AdminAuditLog'
import { BaseController } from '@controllers/BaseController'
import { Dispute } from '@app/models/Dispute'
import { Job } from '@app/models/Job'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { Refund } from '@app/models/Refund'
import { Report } from '@app/models/Report'
import { SupportTicket } from '@app/models/SupportTicket'
import { User } from '@app/models/User'

const DISPUTE_CLOSED = ['resolved-refund', 'resolved-no-action', 'closed']

const n = (value: unknown): number => Number(value ?? 0)

/**
 * Admin/MetricsController
 *
 * Read-only operational overview for the dashboard landing: account, order,
 * revenue, refund, and moderation-queue counts plus recent admin activity.
 * Gated by `metrics.view`. All counts/sums run in SQL.
 */
export default class AdminMetricsController extends BaseController {
    async overview () {
        const [
            users, suspended, clients, creators,
            jobsActive, jobsCompleted, jobsDisputed,
            ordersPaid, ordersAwaiting, ordersRefunded,
            gmv, refundsProcessed, refundsTotal,
            disputesActive, reportsOpen, ticketsOpen,
            recent,
        ] = await Promise.all([
            User.query().count().then(n),
            User.query().whereRaw('suspended_at IS NOT NULL').count().then(n),
            User.query().where({ role: 'client' }).count().then(n),
            User.query().where({ role: 'creator' }).count().then(n),
            Job.query().where({ status: 'active' }).count().then(n),
            Job.query().where({ status: 'completed' }).count().then(n),
            Job.query().where({ status: 'disputed' }).count().then(n),
            MarketplaceOrder.query().whereIn('status', ['paid', 'fulfilling', 'shipped', 'delivered']).count().then(n),
            MarketplaceOrder.query().where({ status: 'pending_payment' }).count().then(n),
            MarketplaceOrder.query().where({ status: 'refunded' }).count().then(n),
            PaymentTransaction.query().where({ status: 'success' }).sum('amount').then(n),
            Refund.query().where({ status: 'processed' }).count().then(n),
            Refund.query().where({ status: 'processed' }).sum('amount').then(n),
            Dispute.query().whereNotIn('status', DISPUTE_CLOSED as never).count().then(n),
            Report.query().whereIn('status', ['pending', 'reviewing']).count().then(n),
            SupportTicket.query().whereIn('status', ['open', 'in-progress']).count().then(n),
            AdminAuditLog.query().orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).limit(10).get(),
        ])

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                users: { total: users, suspended, clients, creators },
                sewOrders: { active: jobsActive, completed: jobsCompleted, disputed: jobsDisputed },
                marketplaceOrders: { paid: ordersPaid, awaitingPayment: ordersAwaiting, refunded: ordersRefunded },
                revenue: { gmv, refundedTotal: refundsTotal, net: gmv - refundsTotal, refundsProcessed },
                queues: { openReports: reportsOpen, openTickets: ticketsOpen, activeDisputes: disputesActive },
                recentActivity: recent.all().map(entry => ({
                    action: entry.getAttribute('action'),
                    adminId: entry.getAttribute('adminId') ?? null,
                    targetType: entry.getAttribute('targetType') ?? null,
                    targetId: entry.getAttribute('targetId') ?? null,
                    createdAt: entry.getAttribute('createdAt'),
                })),
            },
        }
    }
}
