import AdminAccessController from '@controllers/admin/AccessController'
import AdminAuditController from '@controllers/admin/AuditController'
import AdminContentController from '@controllers/admin/ContentController'
import AdminEntitlementController from '@controllers/admin/EntitlementController'
import AdminGamificationController from '@controllers/admin/GamificationController'
import AdminKycController from '@controllers/admin/KycController'
import AdminMarketplaceController from '@controllers/admin/MarketplaceController'
import AdminMetricsController from '@controllers/admin/MetricsController'
import AdminRefundController from '@controllers/admin/RefundController'
import AdminReportController from '@controllers/admin/ReportController'
import AdminSupportTicketController from '@controllers/admin/SupportTicketController'
import AdminUsersController from '@controllers/admin/UsersController'
import { Router } from '@arkstack/driver-express'
import { adminHost } from 'src/app/http/middlewares/adminHost'
import { auth } from '@arkstack/driver-express/middlewares'
import { requirePermission } from 'src/app/http/middlewares/requirePermission'

// Admin endpoints. The surface is host-gated (localhost / ADMIN_HOST → else 404),
// then each route requires a specific permission (RBAC; admins are regular users
// holding ≥1 admin role/permission). Controllers live under `controllers/admin/`.
Router.middleware([auth, adminHost()], () => {
  // The caller's own effective permissions (no specific permission required) — the
  // admin SPA calls this to decide which surfaces/controls to render.
  Router.get('/admin/me', [AdminAccessController, 'me'])

  // Support triage: list every ticket, move its status / post a response.
  Router.get('/admin/support', [AdminSupportTicketController, 'index'], [requirePermission('support.manage')])
  Router.patch('/admin/support/:supportTicket', [AdminSupportTicketController, 'update'], [requirePermission('support.manage')])

  // Moderation queue: list reports, move status / leave a resolution.
  Router.get('/admin/reports', [AdminReportController, 'index'], [requirePermission('reports.moderate')])
  Router.patch('/admin/reports/:report', [AdminReportController, 'update'], [requirePermission('reports.moderate')])

  // Content takedown/restore (sew-posts, reviews) — hides content + actions reports.
  const takedown = [requirePermission('content.takedown')]
  Router.post('/admin/content/:type/:id/takedown', [AdminContentController, 'takedown'], takedown)
  Router.post('/admin/content/:type/:id/restore', [AdminContentController, 'restore'], takedown)

  // Refunds: issue against a paid order, list, and reconcile payments vs refunds.
  Router.get('/admin/payments/reconciliation', [AdminRefundController, 'reconciliation'], [requirePermission('refunds.manage')])
  Router.get('/admin/refunds', [AdminRefundController, 'index'], [requirePermission('refunds.manage')])
  Router.post('/admin/marketplace-orders/:order/refund', [AdminRefundController, 'issue'], [requirePermission('refunds.manage')])

  // Gamification ledger tools: manual coin adjustments + the audit trail.
  Router.get('/admin/gamification/adjustments', [AdminGamificationController, 'adjustments'], [requirePermission('gamification.adjust')])
  // Scheduled maintenance: boost expiry, quest resets, tier recompute (static before :user).
  Router.post('/admin/gamification/sweep', [AdminGamificationController, 'sweep'], [requirePermission('maintenance.run')])
  Router.post('/admin/gamification/:user/coins', [AdminGamificationController, 'adjustCoins'], [requirePermission('gamification.adjust')])

  // Marketplace oversight: listings (view/unpublish/publish) + order inspection.
  const marketplace = [requirePermission('marketplace.manage')]
  Router.get('/admin/listings', [AdminMarketplaceController, 'listings'], marketplace)
  Router.post('/admin/listings/:listing/unpublish', [AdminMarketplaceController, 'unpublish'], marketplace)
  Router.post('/admin/listings/:listing/publish', [AdminMarketplaceController, 'publish'], marketplace)
  Router.get('/admin/marketplace-orders', [AdminMarketplaceController, 'orders'], marketplace)
  Router.get('/admin/marketplace-orders/:order', [AdminMarketplaceController, 'order'], marketplace)

  // Dashboard overview metrics (read-only).
  Router.get('/admin/metrics', [AdminMetricsController, 'overview'], [requirePermission('metrics.view')])

  // Admin-action audit trail (read-only).
  Router.get('/admin/audit', [AdminAuditController, 'index'], [requirePermission('audit.view')])

  // User management: directory, detail, suspend/reactivate, force-logout.
  const users = [requirePermission('users.manage')]
  Router.get('/admin/users', [AdminUsersController, 'index'], users)
  Router.get('/admin/users/:user', [AdminUsersController, 'show'], users)
  Router.post('/admin/users/:user/suspend', [AdminUsersController, 'suspend'], users)
  Router.post('/admin/users/:user/reactivate', [AdminUsersController, 'reactivate'], users)
  Router.post('/admin/users/:user/logout', [AdminUsersController, 'forceLogout'], users)

  // KYC review queue: list submissions, inspect, approve/reject.
  const kyc = [requirePermission('kyc.review')]
  Router.get('/admin/kyc', [AdminKycController, 'index'], kyc)
  Router.get('/admin/kyc/:kyc', [AdminKycController, 'show'], kyc)
  Router.post('/admin/kyc/:kyc/approve', [AdminKycController, 'approve'], kyc)
  Router.post('/admin/kyc/:kyc/reject', [AdminKycController, 'reject'], kyc)

  // Entitlement administration: grant/revoke Itta Plus / Creator Pro.
  const entitlements = [requirePermission('entitlements.manage')]
  Router.post('/admin/users/:user/entitlements', [AdminEntitlementController, 'grant'], entitlements)
  Router.delete('/admin/users/:user/entitlements/:plan', [AdminEntitlementController, 'revoke'], entitlements)

  // RBAC administration: permission catalog, role bundles, per-user access.
  const access = [requirePermission('admin.manage')]
  Router.get('/admin/permissions', [AdminAccessController, 'permissions'], access)
  Router.get('/admin/roles', [AdminAccessController, 'roles'], access)
  Router.post('/admin/roles', [AdminAccessController, 'createRole'], access)
  Router.patch('/admin/roles/:role', [AdminAccessController, 'updateRole'], access)
  Router.delete('/admin/roles/:role', [AdminAccessController, 'deleteRole'], access)
  Router.get('/admin/users/:user/access', [AdminAccessController, 'userAccess'], access)
  Router.post('/admin/users/:user/roles', [AdminAccessController, 'assignRole'], access)
  Router.delete('/admin/users/:user/roles/:role', [AdminAccessController, 'revokeRole'], access)
  Router.put('/admin/users/:user/permissions', [AdminAccessController, 'setPermission'], access)
  Router.delete('/admin/users/:user/permissions/:permission', [AdminAccessController, 'clearPermission'], access)
})

export default () => { }
