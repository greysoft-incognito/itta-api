import { AdminAuditLog } from '@app/models/AdminAuditLog'
import { BaseController } from '@controllers/BaseController'
import { DashboardStats } from '@app/support/admin-metrics/DashboardStats'
import { Dispute } from '@app/models/Dispute'
import { Job } from '@app/models/Job'
import { KycProfile } from '@app/models/KycProfile'
import { MarketListing } from '@app/models/MarketListing'
import { MarketplaceOrder } from '@app/models/MarketplaceOrder'
import { PaymentTransaction } from '@app/models/PaymentTransaction'
import { Refund } from '@app/models/Refund'
import { RentalItem } from '@app/models/RentalItem'
import { Report } from '@app/models/Report'
import { Rider } from '@app/models/Rider'
import { SellerPayout } from '@app/models/SellerPayout'
import { Shipment } from '@app/models/Shipment'
import { Subscription } from '@app/models/Subscription'
import { SupportTicket } from '@app/models/SupportTicket'
import { TailorPayout } from '@app/models/TailorPayout'
import { User } from '@app/models/User'

const DISPUTE_CLOSED = ['resolved-refund', 'resolved-no-action', 'closed']

const n = (value: unknown): number => Number(value ?? 0)

/**
 * Admin/MetricsController
 *
 * Read-only dashboard data, gated by `metrics.view`: the current overview,
 * historical series per metric and current breakdowns. All counts and sums run
 * in SQL.
 */
export default class AdminMetricsController extends BaseController {
  async overview() {
    const [
      users,
      suspended,
      clients,
      tailors,
      sellers,
      ridersActive,
      subscriptionsActive,
      listingsLive,
      rentalItemsLive,
      jobsActive,
      jobsCompleted,
      jobsDisputed,
      ordersPaid,
      ordersAwaiting,
      ordersRefunded,
      gmv,
      refundsProcessed,
      refundsTotal,
      disputesActive,
      reportsOpen,
      ticketsOpen,
      kycPending,
      shipmentsUnassigned,
      tailorPayoutsPending,
      sellerPayoutsPending,
      recent,
    ] = await Promise.all([
      User.query().count().then(n),
      User.query().whereRaw('suspended_at IS NOT NULL').count().then(n),
      User.query().where({ role: 'client' }).count().then(n),
      User.query().where({ role: 'tailor' }).count().then(n),
      User.query().where({ role: 'seller' }).count().then(n),
      Rider.query().where({ active: true }).count().then(n),
      Subscription.query().where({ status: 'active' }).count().then(n),
      MarketListing.query().scope('discoverable').count().then(n),
      RentalItem.query().where({ published: true }).count().then(n),
      Job.query().where({ status: 'active' }).count().then(n),
      Job.query().where({ status: 'completed' }).count().then(n),
      Job.query().where({ status: 'disputed' }).count().then(n),
      MarketplaceOrder.query()
        .whereIn('status', ['paid', 'fulfilling', 'shipped', 'delivered'])
        .count()
        .then(n),
      MarketplaceOrder.query().where({ status: 'pending_payment' }).count().then(n),
      MarketplaceOrder.query().where({ status: 'refunded' }).count().then(n),
      PaymentTransaction.query().where({ status: 'success' }).sum('amount').then(n),
      Refund.query().where({ status: 'processed' }).count().then(n),
      Refund.query().where({ status: 'processed' }).sum('amount').then(n),
      Dispute.query()
        .whereNotIn('status', DISPUTE_CLOSED as never)
        .count()
        .then(n),
      Report.query().whereIn('status', ['pending', 'reviewing']).count().then(n),
      SupportTicket.query().whereIn('status', ['open', 'in-progress']).count().then(n),
      KycProfile.query().where({ status: 'pending' }).count().then(n),
      Shipment.query().where({ status: 'unassigned' }).count().then(n),
      TailorPayout.query().where({ status: 'pending' }).count().then(n),
      SellerPayout.query().where({ status: 'pending' }).count().then(n),
      AdminAuditLog.query()
        .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
        .limit(10)
        .get(),
    ])

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        users: { total: users, suspended, clients, tailors, sellers },
        supply: {
          activeRiders: ridersActive,
          activeSubscriptions: subscriptionsActive,
          liveListings: listingsLive,
          liveRentalItems: rentalItemsLive,
        },
        sewOrders: { active: jobsActive, completed: jobsCompleted, disputed: jobsDisputed },
        marketplaceOrders: {
          paid: ordersPaid,
          awaitingPayment: ordersAwaiting,
          refunded: ordersRefunded,
        },
        revenue: { gmv, refundedTotal: refundsTotal, net: gmv - refundsTotal, refundsProcessed },
        queues: {
          openReports: reportsOpen,
          openTickets: ticketsOpen,
          activeDisputes: disputesActive,
          pendingKyc: kycPending,
          unassignedDeliveries: shipmentsUnassigned,
          pendingPayouts: tailorPayoutsPending + sellerPayoutsPending,
        },
        recentActivity: recent.all().map((entry) => ({
          action: entry.getAttribute('action'),
          adminId: entry.getAttribute('adminId') ?? null,
          targetType: entry.getAttribute('targetType') ?? null,
          targetId: entry.getAttribute('targetId') ?? null,
          createdAt: entry.getAttribute('createdAt'),
        })),
      },
    }
  }

  /** Historical series for every tracked metric over `?range=` (7d, 30d, 90d, 12m). */
  async series() {
    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: await new DashboardStats().series(this.query.range),
    }
  }

  /** Current distributions by status, role, category and place. */
  async breakdowns() {
    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: await new DashboardStats().breakdowns(),
    }
  }
}
