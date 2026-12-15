import AddressController from 'src/app/http/controllers/commerce/AddressController'
import BankController from 'src/app/http/controllers/commerce/BankController'
import CartController from 'src/app/http/controllers/commerce/CartController'
import CheckoutController from 'src/app/http/controllers/commerce/CheckoutController'
import KycWebhookController from 'src/app/http/controllers/webhooks/KycWebhookController'
import MarketplaceOrderController from 'src/app/http/controllers/commerce/MarketplaceOrderController'
import PaymentController from 'src/app/http/controllers/commerce/PaymentController'
import ProfileManagerController from 'src/app/http/controllers/commerce/ProfileManagerController'
import RentalBookingController from 'src/app/http/controllers/commerce/RentalBookingController'
import { Router } from '@arkstack/driver-express'
import SellerPayoutController from 'src/app/http/controllers/commerce/SellerPayoutController'
import SellerRentalController from 'src/app/http/controllers/commerce/SellerRentalController'
import SubscriptionController from 'src/app/http/controllers/commerce/SubscriptionController'
import TailorPayoutController from 'src/app/http/controllers/commerce/TailorPayoutController'
import { auth } from 'src/app/http/middlewares/auth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

// Paystack server-to-server confirmation — public, HMAC-verified in the handler.
Router.post('/webhooks/paystack', [PaymentController, 'webhook'])

// KYC provider (Arkyc) session-decision webhook — public, signature-verified.
Router.post('/webhooks/kyc', [KycWebhookController, 'store'])

// Shipping / fitting addresses. The `/default` action precedes the `:address` param.
Router.middleware([auth], () => {
  Router.get('/me/addresses', [AddressController, 'index'])
  Router.post('/me/addresses', [AddressController, 'create'])
  Router.patch('/me/addresses/:address/default', [AddressController, 'setDefault'])
  Router.patch('/me/addresses/:address', [AddressController, 'update'])
  Router.delete('/me/addresses/:address', [AddressController, 'destroy'])

  // Persistent marketplace cart. Static `/items` precedes the `:item` param.
  Router.get('/me/cart', [CartController, 'show'])
  Router.delete('/me/cart', [CartController, 'clear'])
  Router.post('/me/cart/items', [CartController, 'addItem'])
  Router.patch('/me/cart/items/:item', [CartController, 'updateItem'])
  Router.delete('/me/cart/items/:item', [CartController, 'removeItem'])

  // Marketplace checkout → pending-payment orders (one per seller).
  Router.post('/checkout', [CheckoutController, 'create'])

  // Supported banks for payout-account setup (proxied from Paystack, cached).
  Router.get('/banks', [BankController, 'index'])

  // Payments: initialize, then client-side verify after the Paystack redirect.
  Router.post('/marketplace-orders/:order/pay', [PaymentController, 'pay'])
  Router.post('/orders/:job/pay', [PaymentController, 'payOrder'])
  Router.get('/payments/:reference/verify', [PaymentController, 'verify'])

  // Premium subscriptions: list plans, subscribe (→ Paystack), verify, manage.
  // Static segments precede the `:subscription` param.
  Router.get('/plans', [SubscriptionController, 'plans'])
  Router.get('/me/plan', [SubscriptionController, 'myPlan'])
  Router.get('/me/subscriptions', [SubscriptionController, 'mine'])
  Router.post('/subscriptions', [SubscriptionController, 'subscribe'])
  Router.get('/subscriptions/verify/:reference', [SubscriptionController, 'verify'])
  Router.post('/subscriptions/:subscription/cancel', [SubscriptionController, 'cancel'])

  // Buyer order views.
  Router.get('/me/orders', [MarketplaceOrderController, 'mine'])
  Router.get('/me/orders/:order', [MarketplaceOrderController, 'show'])
  Router.patch('/me/orders/:order/cancel', [MarketplaceOrderController, 'cancel'])

  // Seller sales + fulfilment (legacy /me/sales kept for back-compat).
  Router.get('/me/sales', [MarketplaceOrderController, 'sales'])
  Router.patch('/me/sales/:order/ship', [MarketplaceOrderController, 'ship'])
  Router.patch('/me/sales/:order/deliver', [MarketplaceOrderController, 'deliver'])

  // Canonical seller fulfilment surface (Phase 14C). `summary` precedes the
  // `:order` param so it isn't captured as an order id.
  Router.get('/me/seller/orders', [MarketplaceOrderController, 'sales'])
  Router.get('/me/seller/sales/summary', [MarketplaceOrderController, 'salesSummary'])
  Router.get('/me/seller/orders/:order', [MarketplaceOrderController, 'sellerOrderShow'])
  Router.patch('/me/seller/orders/:order/status', [MarketplaceOrderController, 'advanceStatus'])

  // Renter rentals: book + drive the lifecycle the renter owns (pay, collect,
  // return, cancel, accept/dispute a damage claim). Static `/me/rentals`
  // precedes the `:rental` param.
  Router.get('/me/rentals', [RentalBookingController, 'mine'])
  Router.post('/me/rentals', [RentalBookingController, 'book'])
  Router.get('/me/rentals/:rental', [RentalBookingController, 'show'])
  Router.post('/me/rentals/:rental/pay', [RentalBookingController, 'pay'])
  Router.post('/me/rentals/:rental/collect', [RentalBookingController, 'collect'])
  Router.post('/me/rentals/:rental/return', [RentalBookingController, 'markReturned'])
  Router.post('/me/rentals/:rental/cancel', [RentalBookingController, 'cancel'])
  Router.post('/me/rentals/:rental/accept-claim', [RentalBookingController, 'acceptClaim'])
  Router.post('/me/rentals/:rental/dispute', [RentalBookingController, 'dispute'])
})

// Seller-side rentals (BACKEND_TODO §8.d/§8.m): rental-item CRUD + booking management
// (collect / return / resolve via clean refund or damage claim). Seller-gated.
Router.middleware([auth, requireRole('seller')], () => {
  Router.get('/me/seller/rental-items', [SellerRentalController, 'items'])
  Router.post('/me/seller/rental-items', [SellerRentalController, 'store'])
  Router.get('/me/seller/rental-bookings', [SellerRentalController, 'bookings'])
  Router.get('/me/seller/rental-items/:rental', [SellerRentalController, 'showItem'])
  Router.patch('/me/seller/rental-items/:rental', [SellerRentalController, 'update'])
  Router.delete('/me/seller/rental-items/:rental', [SellerRentalController, 'destroy'])
  Router.get('/me/seller/rental-items/:rental/bookings', [SellerRentalController, 'itemBookings'])
  Router.post('/me/seller/rental-bookings/:rental/collect', [SellerRentalController, 'collect'])
  Router.post('/me/seller/rental-bookings/:rental/return', [SellerRentalController, 'markReturned'])
  Router.post('/me/seller/rental-bookings/:rental/clean-return', [
    SellerRentalController,
    'cleanReturn',
  ])
  Router.post('/me/seller/rental-bookings/:rental/damage-claim', [
    SellerRentalController,
    'damageClaim',
  ])
})

// Seller payouts (Phase 14D) — earnings balance, withdrawal history/requests,
// and one-time payout-account setup. Seller-role gated.
Router.middleware([auth, requireRole('seller')], () => {
  Router.get('/me/seller/balance', [SellerPayoutController, 'balance'])
  Router.get('/me/seller/payouts', [SellerPayoutController, 'index'])
  Router.post('/me/seller/payouts', [SellerPayoutController, 'request'])
  Router.post('/me/seller/payout-account', [SellerPayoutController, 'setAccount'])
})

// Tailor payouts — earnings balance (from completed/active jobs net of the
// platform fee), withdrawal history/requests, and one-time payout-account setup.
// Tailor-role gated; mirrors the seller payout surface.
Router.middleware([auth, requireRole('tailor')], () => {
  Router.get('/me/tailor/balance', [TailorPayoutController, 'balance'])
  Router.get('/me/tailor/payouts', [TailorPayoutController, 'index'])
  Router.post('/me/tailor/payouts', [TailorPayoutController, 'request'])
  Router.post('/me/tailor/payout-account', [TailorPayoutController, 'setAccount'])

  // Owner delegation (Phase 15D): the profile owner delegates/revokes a curator's
  // management of their own tailor profile, with a scope. Static before `:manager`.
  Router.get('/me/tailor/managers', [ProfileManagerController, 'index'])
  Router.post('/me/tailor/managers', [ProfileManagerController, 'store'])
  Router.delete('/me/tailor/managers/:manager', [ProfileManagerController, 'destroy'])
})
