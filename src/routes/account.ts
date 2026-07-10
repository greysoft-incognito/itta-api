import AccountController from 'src/app/http/controllers/users/AccountController'
import ActivityController from 'src/app/http/controllers/users/ActivityController'
import AvatarController from 'src/app/http/controllers/users/AvatarController'
import UploadController from 'src/app/http/controllers/users/UploadController'
import GamificationController from 'src/app/http/controllers/users/GamificationController'
import KycController from 'src/app/http/controllers/users/KycController'
import ProfilesController from 'src/app/http/controllers/users/ProfilesController'
import TwoFactorController from 'src/app/http/controllers/users/TwoFactorController'
import EntitlementController from 'src/app/http/controllers/users/EntitlementController'
import NotificationController from 'src/app/http/controllers/users/NotificationController'
import PreferenceController from 'src/app/http/controllers/users/PreferenceController'
import ReferralController from 'src/app/http/controllers/users/ReferralController'
import ProfileController from 'src/app/http/controllers/users/ProfileController'
import { Router } from '@arkstack/driver-express'
import SavedItemController from 'src/app/http/controllers/users/SavedItemController'
import SupportTicketController from 'src/app/http/controllers/users/SupportTicketController'
import { limiter } from '@arkstack/driver-express/middlewares'
import { auth } from 'src/app/http/middlewares/auth'

// Notifications and activity are read/dismiss only — content is produced by
// domain services, never created or edited by users. Static routes precede the
// `:notification` ones.
Router.middleware([auth], () => {
  Router.get('/notifications', [NotificationController, 'index'])
  Router.get('/notifications/unread-count', [NotificationController, 'unreadCount'])
  Router.get('/notifications/preferences', [NotificationController, 'preferences'])
  Router.put('/notifications/preferences', [NotificationController, 'updatePreferences'])
  Router.post('/notifications/read-all', [NotificationController, 'markAllRead'])
  Router.post('/notifications/topic/:topic/mark-read', [NotificationController, 'markTopicRead'])
  Router.patch('/notifications/:notification/read', [NotificationController, 'markRead'])
  Router.delete('/notifications/:notification', [NotificationController, 'dismiss'])

  Router.get('/activities', [ActivityController, 'index'])
  Router.delete('/activities/:activity', [ActivityController, 'dismiss'])
})

Router.get('/me/profile', [ProfileController, 'show'], [auth])
Router.put('/me/profile', [ProfileController, 'update'], [auth])

// The user's role-profiles (the frontend's "accounts"): list, link the other, switch active.
// `managed-profiles` (curator's granted profiles) precedes the `:profile`-free list route.
Router.get('/me/managed-profiles', [ProfilesController, 'managed'], [auth])
Router.get('/me/profiles', [ProfilesController, 'index'], [auth])
Router.post('/me/profiles', [ProfilesController, 'create'], [auth])
Router.post('/me/profiles/switch', [ProfilesController, 'switch'], [auth])
Router.get('/me/preferences', [PreferenceController, 'show'], [auth])
Router.put('/me/preferences', [PreferenceController, 'update'], [auth])

// Account security + lifecycle (session listing/revocation lives on /auth).
Router.middleware([auth], () => {
  Router.put('/me/password', [AccountController, 'changePassword'])
  Router.put('/me/email', [AccountController, 'changeEmail'])
  Router.put('/me/phone', [AccountController, 'changePhone'])
  Router.post('/me/data-export', [AccountController, 'requestExport'])
  Router.get('/me/data-export/download', [AccountController, 'downloadExport'])
  Router.get('/me/data-export', [AccountController, 'exportStatus'])
  Router.post('/me/deletion', [AccountController, 'requestDeletion'])
  Router.delete('/me/deletion', [AccountController, 'cancelDeletion'])
  Router.get('/me/deletion', [AccountController, 'deletionStatus'])

  // Referrals — read-only; attribution/conversion happen server-side.
  Router.get('/me/referrals/stats', [ReferralController, 'stats'])
  Router.get('/me/referrals/code', [ReferralController, 'code'])
  Router.get('/me/referrals', [ReferralController, 'index'])

  // Identity verification (KYC), provider-driven (Arkyc). `identity` → Tier 1,
  // `address` → Tier 2. The widget runs client-side; we open + reconcile sessions.
  Router.get('/me/kyc', [KycController, 'show'])
  Router.post('/me/kyc/sessions', [KycController, 'createSession'])
  Router.put('/me/kyc/sessions/:session', [KycController, 'reconcile'])

  // 2FA enrollment from settings (login-time challenge already lives on /auth).
  Router.get('/me/2fa', [TwoFactorController, 'status'])
  Router.post('/me/2fa/setup', [TwoFactorController, 'setup'])
  Router.post('/me/2fa/enable', [TwoFactorController, 'enable'])
  Router.delete('/me/2fa', [TwoFactorController, 'disable'])

  // Gamification — server-owned profile; the engine applies the canonical rules.
  Router.get('/me/gamification/config', [GamificationController, 'config'])
  Router.get('/me/gamification', [GamificationController, 'show'])
  Router.post('/me/gamification/events', [GamificationController, 'track'])
  Router.post('/me/gamification/claim/:quest', [GamificationController, 'claim'])
  Router.post('/me/gamification/spend', [GamificationController, 'spend'])
  Router.post('/me/gamification/moments/:moment/dismiss', [GamificationController, 'dismiss'])

  // Support: help questions, suggestions, problem reports, product ratings.
  // Creation is rate-limited (abuse control); listing/detail are owner-scoped.
  // Admin triage lives in routes/admin.ts.
  Router.post('/me/support', [SupportTicketController, 'create'], [limiter(10, 60)])
  Router.get('/me/support', [SupportTicketController, 'index'])
  Router.get('/me/support/:supportTicket', [SupportTicketController, 'show'])
})
Router.post('/me/avatar', [AvatarController, 'create'], [auth])
Router.delete('/me/avatar', [AvatarController, 'destroy'], [auth])
Router.post('/me/uploads', [UploadController, 'image'], [auth])
Router.get('/me/entitlements', [EntitlementController, 'index'], [auth])
Router.get('/me/saved/designs', [SavedItemController, 'designs'], [auth])
Router.get('/me/saved/fabrics', [SavedItemController, 'fabrics'], [auth])
