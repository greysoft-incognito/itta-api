import AdminAccessController from '@controllers/admin/AccessController'
import AdminAuditController from '@controllers/admin/AuditController'
import AdminCollectionController from '@controllers/catalog/CollectionController'
import CarouselController from '@controllers/catalog/CarouselController'
import AdminContentController from '@controllers/admin/ContentController'
import AdminDispatchController from '@controllers/admin/DispatchController'
import AdminDisputeController from '@controllers/admin/DisputeController'
import AdminEntitlementController from '@controllers/admin/EntitlementController'
import AdminGamificationController from '@controllers/admin/GamificationController'
import AdminKycController from '@controllers/admin/KycController'
import AdminMarketplaceController from '@controllers/admin/MarketplaceController'
import AdminMetricsController from '@controllers/admin/MetricsController'
import AdminPartnerController from '@controllers/admin/PartnerController'
import AdminPayoutController from '@controllers/admin/PayoutController'
import AdminPlanController from '@controllers/admin/PlanController'
import AdminRefundController from '@controllers/admin/RefundController'
import AdminRentalController from '@controllers/admin/RentalController'
import AdminRentalTermsController from '@controllers/catalog/RentalController'
import AdminStyleEventController from '@controllers/admin/StyleEventController'
import AdminSubscriptionController from '@controllers/admin/SubscriptionController'
import AdminReportController from '@controllers/admin/ReportController'
import AdminRiderController from '@controllers/admin/RiderController'
import AdminSupportTicketController from '@controllers/admin/SupportTicketController'
import AdminUsersController from '@controllers/admin/UsersController'
import { Router } from '@arkstack/driver-express'
import { adminHost } from 'src/app/http/middlewares/adminHost'
import { auth } from 'src/app/http/middlewares/auth'
import { requirePermission } from 'src/app/http/middlewares/requirePermission'

// Admin endpoints. The surface is host-gated (localhost / ADMIN_HOST → else 404),
// then each route requires a specific permission (RBAC; admins are regular users
// holding ≥1 admin role/permission). Controllers live under `controllers/admin/`.
// The caller's own permissions and the read-only dashboard are permission-gated but
// not host-gated, so admins can open the dashboard from the mobile app.
Router.group(
  'admin/',
  () => {
    Router.get('/me', [AdminAccessController, 'me'])

    const metrics = [requirePermission('metrics.view')]

    Router.get('/metrics', [AdminMetricsController, 'overview'], metrics)
    Router.get('/metrics/series', [AdminMetricsController, 'series'], metrics)
    Router.get('/metrics/breakdowns', [AdminMetricsController, 'breakdowns'], metrics)
  },
  [auth],
)

Router.group(
  'admin/',
  () => {
    // Support triage: list/inspect tickets, post a follow-up message, move status / respond.
    const support = [requirePermission('support.manage')]

    Router.get('/support', [AdminSupportTicketController, 'index'], support)
    Router.get('/support/:supportTicket', [AdminSupportTicketController, 'show'], support)
    Router.post(
      '/support/:supportTicket/messages',
      [AdminSupportTicketController, 'postMessage'],
      support,
    )
    Router.patch('/support/:supportTicket', [AdminSupportTicketController, 'update'], support)

    // Moderation queue: list/inspect reports, move status / leave a resolution.
    const reports = [requirePermission('reports.moderate')]

    Router.get('/reports', [AdminReportController, 'index'], reports)
    Router.get('/reports/:report', [AdminReportController, 'show'], reports)
    Router.patch('/reports/:report', [AdminReportController, 'update'], reports)

    // Content takedown/restore (sew-posts, reviews) — hides content + actions reports.
    const takedown = [requirePermission('content.takedown')]

    Router.post('/content/:type/:id/takedown', [AdminContentController, 'takedown'], takedown)
    Router.post('/content/:type/:id/restore', [AdminContentController, 'restore'], takedown)

    // Dispute queue (read-only list + detail; resolution stays on POST /disputes/:dispute/resolve).
    const disputes = [requirePermission('disputes.resolve')]

    Router.get('/disputes', [AdminDisputeController, 'index'], disputes)
    Router.get('/disputes/:dispute', [AdminDisputeController, 'show'], disputes)

    // Refunds: issue against a paid order, list/inspect, and reconcile payments vs refunds.
    const refunds = [requirePermission('refunds.manage')]

    Router.get('/payments/reconciliation', [AdminRefundController, 'reconciliation'], refunds)
    Router.get('/refunds', [AdminRefundController, 'index'], refunds)
    Router.get('/refunds/:refund', [AdminRefundController, 'show'], refunds)
    Router.post('/marketplace-orders/:order/refund', [AdminRefundController, 'issue'], refunds)

    // Seller payouts reconciliation + the tunable marketplace platform fee (Phase 14D).
    Router.get('/payouts', [AdminPayoutController, 'index'], refunds)
    Router.get('/settings/platform-fee', [AdminPayoutController, 'platformFee'], refunds)
    Router.put('/settings/platform-fee', [AdminPayoutController, 'setPlatformFee'], refunds)

    // Per-account commission matrix (role × buy/sell). `platform-fee` above stays
    // as an alias for the seller selling cell.
    Router.get('/settings/commissions', [AdminPayoutController, 'commissions'], refunds)
    Router.put('/settings/commissions', [AdminPayoutController, 'setCommissions'], refunds)

    // Withdrawal policy: processing fee, clearing days, minimum (shown + enforced).
    Router.get('/settings/payout-policy', [AdminPayoutController, 'payoutPolicy'], refunds)
    Router.put('/settings/payout-policy', [AdminPayoutController, 'setPayoutPolicy'], refunds)

    // Gamification ledger tools: manual coin adjustments + the audit trail.
    Router.get(
      '/gamification/adjustments',
      [AdminGamificationController, 'adjustments'],
      [requirePermission('gamification.adjust')],
    )
    // Scheduled maintenance: boost expiry, quest resets, tier recompute (static before :user).
    Router.post(
      '/gamification/sweep',
      [AdminGamificationController, 'sweep'],
      [requirePermission('maintenance.run')],
    )
    Router.post(
      '/gamification/:user/coins',
      [AdminGamificationController, 'adjustCoins'],
      [requirePermission('gamification.adjust')],
    )

    // Curated collection management (spotlights / flash sales / feeds).
    const collections = [requirePermission('marketplace.manage')]

    Router.get('/collections', [AdminCollectionController, 'adminIndex'], collections)
    Router.post('/collections', [AdminCollectionController, 'store'], collections)
    Router.patch('/collections/:collection', [AdminCollectionController, 'update'], collections)
    Router.delete('/collections/:collection', [AdminCollectionController, 'destroy'], collections)

    // Home hero carousel slides. Static `reorder` precedes the `:slide` param.
    Router.get('/carousel', [CarouselController, 'adminIndex'], collections)
    Router.post('/carousel', [CarouselController, 'store'], collections)
    Router.patch('/carousel/reorder', [CarouselController, 'reorder'], collections)
    Router.get('/carousel/:slide', [CarouselController, 'show'], collections)
    Router.patch('/carousel/:slide', [CarouselController, 'update'], collections)
    Router.delete('/carousel/:slide', [CarouselController, 'destroy'], collections)

    // Style Day events and their discounted styles.
    Router.get('/style-events', [AdminStyleEventController, 'index'], collections)
    Router.post('/style-events', [AdminStyleEventController, 'store'], collections)
    Router.get('/style-events/:event', [AdminStyleEventController, 'show'], collections)
    Router.put('/style-events/:event', [AdminStyleEventController, 'update'], collections)
    Router.delete('/style-events/:event', [AdminStyleEventController, 'destroy'], collections)

    // Versioned rental terms — re-publish the renter-facing contract.
    Router.put('/settings/rental-terms', [AdminRentalTermsController, 'setTerms'], collections)

    // Marketplace oversight: listings (view/unpublish/publish) + order inspection.
    const marketplace = [requirePermission('marketplace.manage')]

    Router.get('/listings', [AdminMarketplaceController, 'listings'], marketplace)
    Router.get('/listings/:listing', [AdminMarketplaceController, 'listing'], marketplace)
    Router.post(
      '/listings/:listing/unpublish',
      [AdminMarketplaceController, 'unpublish'],
      marketplace,
    )
    Router.post('/listings/:listing/publish', [AdminMarketplaceController, 'publish'], marketplace)
    Router.get('/marketplace-orders', [AdminMarketplaceController, 'orders'], marketplace)
    Router.get('/marketplace-orders/:order', [AdminMarketplaceController, 'order'], marketplace)

    // Rentals oversight: items (view/unpublish/publish) + booking inspection.
    // Static segments precede the `:rental` param.
    Router.get('/rental-items', [AdminRentalController, 'items'], marketplace)
    Router.get('/rental-bookings', [AdminRentalController, 'bookings'], marketplace)
    Router.get('/rental-bookings/:rental', [AdminRentalController, 'booking'], marketplace)
    Router.get('/rental-items/:rental', [AdminRentalController, 'item'], marketplace)
    Router.post(
      '/rental-items/:rental/unpublish',
      [AdminRentalController, 'unpublish'],
      marketplace,
    )
    Router.post('/rental-items/:rental/publish', [AdminRentalController, 'publish'], marketplace)

    // Admin-action audit trail (read-only).
    Router.get('/audit', [AdminAuditController, 'index'], [requirePermission('audit.view')])

    // Measurement API partners: provision, scope, suspend, rotate secrets.
    const partners = [requirePermission('partners.manage')]

    Router.get('/partners', [AdminPartnerController, 'index'], partners)
    Router.post('/partners', [AdminPartnerController, 'store'], partners)
    Router.get('/partners/:partner', [AdminPartnerController, 'show'], partners)
    Router.patch('/partners/:partner', [AdminPartnerController, 'update'], partners)
    Router.post('/partners/:partner/secret', [AdminPartnerController, 'rotateSecret'], partners)
    Router.get('/partners/:partner/access-log', [AdminPartnerController, 'accessLog'], partners)

    // User management: directory, detail, suspend/reactivate, force-logout.
    const users = [requirePermission('users.manage')]

    Router.get('/users', [AdminUsersController, 'index'], users)
    Router.get('/users/:user', [AdminUsersController, 'show'], users)
    Router.get('/users/:user/listings', [AdminUsersController, 'listings'], users)
    Router.post('/users/:user/suspend', [AdminUsersController, 'suspend'], users)
    Router.post('/users/:user/reactivate', [AdminUsersController, 'reactivate'], users)
    Router.post('/users/:user/logout', [AdminUsersController, 'forceLogout'], users)
    // Curator provisioning (Phase 15B): grant/revoke the multi-tailor-profile capability.
    Router.post('/users/:user/curator', [AdminUsersController, 'grantCurator'], users)
    Router.delete('/users/:user/curator', [AdminUsersController, 'revokeCurator'], users)
    // Curator assignment (Phase 15D): assign/revoke management of another user's
    // profile to a curator, with a permission scope (incl. payouts).
    Router.get('/users/:user/managed-profiles', [AdminUsersController, 'managedProfiles'], users)
    Router.post('/users/:user/managed-profiles', [AdminUsersController, 'assignProfile'], users)
    Router.delete(
      '/users/:user/managed-profiles/:profile',
      [AdminUsersController, 'revokeProfile'],
      users,
    )

    // Dispatch (§8.z): the ops board and the rider roster.
    const delivery = [requirePermission('delivery.manage')]

    Router.get('/shipments', [AdminDispatchController, 'index'], delivery)
    Router.post('/shipments/:shipment/assign', [AdminDispatchController, 'assign'], delivery)
    Router.post('/shipments/:shipment/unassign', [AdminDispatchController, 'unassign'], delivery)
    Router.get('/riders', [AdminRiderController, 'index'], delivery)
    Router.post('/riders', [AdminRiderController, 'store'], delivery)
    Router.get('/riders/:rider', [AdminRiderController, 'show'], delivery)
    Router.get('/riders/:rider/runs', [AdminRiderController, 'runs'], delivery)
    Router.patch('/riders/:rider/active', [AdminRiderController, 'setActive'], delivery)

    // KYC review queue: list submissions, inspect, approve/reject, set a tier directly.
    const kyc = [requirePermission('kyc.review')]

    Router.get('/kyc', [AdminKycController, 'index'], kyc)
    Router.get('/kyc/people', [AdminKycController, 'people'], kyc)
    Router.get('/kyc/:kyc', [AdminKycController, 'show'], kyc)
    Router.post('/kyc/:kyc/approve', [AdminKycController, 'approve'], kyc)
    Router.post('/kyc/:kyc/reject', [AdminKycController, 'reject'], kyc)
    Router.put('/users/:user/kyc', [AdminKycController, 'setTier'], kyc)

    // Entitlement administration: grant/revoke Itta Plus / Tailor Pro.
    const entitlements = [requirePermission('entitlements.manage')]

    Router.post('/users/:user/entitlements', [AdminEntitlementController, 'grant'], entitlements)
    Router.delete(
      '/users/:user/entitlements/:plan',
      [AdminEntitlementController, 'revoke'],
      entitlements,
    )

    // Subscription plan management: plan CRUD (+ features) and subscription oversight.
    // Static `/subscriptions` segments precede the `:subscription` param.
    const plans = [requirePermission('plans.manage')]

    Router.get('/plans', [AdminPlanController, 'index'], plans)
    // Static segment must precede the `:plan` param route below.
    Router.get('/plans/feature-catalog', [AdminPlanController, 'featureCatalog'], plans)
    Router.post('/plans', [AdminPlanController, 'store'], plans)
    Router.get('/subscriptions', [AdminSubscriptionController, 'index'], plans)
    Router.get('/subscriptions/:subscription', [AdminSubscriptionController, 'show'], plans)
    Router.post(
      '/subscriptions/:subscription/cancel',
      [AdminSubscriptionController, 'cancel'],
      plans,
    )
    Router.get('/plans/:plan', [AdminPlanController, 'show'], plans)
    Router.patch('/plans/:plan', [AdminPlanController, 'update'], plans)
    Router.delete('/plans/:plan', [AdminPlanController, 'destroy'], plans)

    // RBAC administration: permission catalog, role bundles, per-user access.
    const access = [requirePermission('admin.manage')]

    Router.get('/permissions', [AdminAccessController, 'permissions'], access)
    Router.get('/roles', [AdminAccessController, 'roles'], access)
    Router.get('/access/users', [AdminAccessController, 'users'], access)
    Router.post('/roles', [AdminAccessController, 'createRole'], access)
    Router.patch('/roles/:role', [AdminAccessController, 'updateRole'], access)
    Router.delete('/roles/:role', [AdminAccessController, 'deleteRole'], access)
    Router.get('/users/:user/access', [AdminAccessController, 'userAccess'], access)
    Router.post('/users/:user/roles', [AdminAccessController, 'assignRole'], access)
    Router.delete('/users/:user/roles/:role', [AdminAccessController, 'revokeRole'], access)
    Router.put('/users/:user/permissions', [AdminAccessController, 'setPermission'], access)
    Router.delete(
      '/users/:user/permissions/:permission',
      [AdminAccessController, 'clearPermission'],
      access,
    )
  },
  [auth, adminHost()],
)

export default () => {}
