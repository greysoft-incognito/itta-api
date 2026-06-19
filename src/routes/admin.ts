import AdminGamificationController from '@controllers/admin/GamificationController'
import AdminRefundController from '@controllers/admin/RefundController'
import AdminReportController from '@controllers/admin/ReportController'
import AdminSupportTicketController from '@controllers/admin/SupportTicketController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { requireRole } from 'src/app/http/middlewares/requireRole'

// Admin-only endpoints. Every route here is gated by auth + the `admin` role;
// admin controllers live under `controllers/admin/`.
Router.middleware([auth, requireRole('admin')], () => {
  // Support triage: list every ticket, move its status / post a response.
  Router.get('/admin/support', [AdminSupportTicketController, 'index'])
  Router.patch('/admin/support/:supportTicket', [AdminSupportTicketController, 'update'])

  // Moderation queue: list reports, move status / leave a resolution.
  Router.get('/admin/reports', [AdminReportController, 'index'])
  Router.patch('/admin/reports/:report', [AdminReportController, 'update'])

  // Refunds: issue against a paid order, list, and reconcile payments vs refunds.
  Router.get('/admin/payments/reconciliation', [AdminRefundController, 'reconciliation'])
  Router.get('/admin/refunds', [AdminRefundController, 'index'])
  Router.post('/admin/marketplace-orders/:order/refund', [AdminRefundController, 'issue'])

  // Gamification ledger tools: manual coin adjustments + the audit trail.
  Router.get('/admin/gamification/adjustments', [AdminGamificationController, 'adjustments'])
  // Scheduled maintenance: boost expiry, quest resets, tier recompute (static before :user).
  Router.post('/admin/gamification/sweep', [AdminGamificationController, 'sweep'])
  Router.post('/admin/gamification/:user/coins', [AdminGamificationController, 'adjustCoins'])
})

export default () => { }
