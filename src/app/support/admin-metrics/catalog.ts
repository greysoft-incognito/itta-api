import { MetricDefinition, type MetricDefinitionInput, type MetricGroup } from './MetricDefinition'

const PAID_ORDER = `status in ('paid', 'fulfilling', 'shipped', 'delivered', 'refunded')`
const BOOKED_RENTAL = `status not in ('pending_payment', 'cancelled')`

type Entry = Omit<MetricDefinitionInput, 'group'>

const GROUPS: Record<MetricGroup, Entry[]> = {
  growth: [
    { key: 'signups', label: 'New accounts', table: 'users', dateColumn: '"createdAt"' },
    {
      key: 'clientSignups',
      label: 'New clients',
      table: 'users',
      dateColumn: '"createdAt"',
      where: `role = 'client'`,
    },
    {
      key: 'tailorSignups',
      label: 'New tailors',
      table: 'tailor_profiles',
      dateColumn: '"createdAt"',
    },
    {
      key: 'sellerSignups',
      label: 'New sellers',
      table: 'seller_profiles',
      dateColumn: '"createdAt"',
    },
    { key: 'riders', label: 'Riders onboarded', table: 'riders', dateColumn: '"createdAt"' },
    {
      key: 'referralsConverted',
      label: 'Referrals converted',
      table: 'referrals',
      dateColumn: 'converted_at',
    },
    {
      key: 'measurements',
      label: 'Measurements saved',
      table: 'measurements',
      dateColumn: '"createdAt"',
    },
    {
      key: 'kycSubmitted',
      label: 'KYC submissions',
      table: 'kyc_profiles',
      dateColumn: 'submitted_at',
    },
    {
      key: 'kycVerified',
      label: 'KYC verified',
      table: 'kyc_profiles',
      dateColumn: 'verified_at',
      where: `status = 'verified'`,
    },
    {
      key: 'subscriptions',
      label: 'New subscriptions',
      table: 'subscriptions',
      dateColumn: 'created_at',
      where: `status <> 'pending'`,
    },
  ],
  revenue: [
    {
      key: 'gmv',
      label: 'GMV (payments collected)',
      format: 'naira',
      table: 'payment_transactions',
      dateColumn: 'created_at',
      aggregate: 'sum',
      valueColumn: 'amount',
      where: `status = 'success'`,
    },
    {
      key: 'payments',
      label: 'Successful payments',
      table: 'payment_transactions',
      dateColumn: 'created_at',
      where: `status = 'success'`,
    },
    {
      key: 'subscriptionRevenue',
      label: 'Subscription revenue',
      format: 'naira',
      table: 'subscription_payments',
      dateColumn: 'created_at',
      aggregate: 'sum',
      valueColumn: 'amount',
      where: `status = 'success'`,
    },
    {
      key: 'rentalRevenue',
      label: 'Rental bookings value',
      format: 'naira',
      table: 'rentals',
      dateColumn: '"createdAt"',
      aggregate: 'sum',
      valueColumn: 'total',
      where: BOOKED_RENTAL,
    },
    {
      key: 'refunds',
      label: 'Refunds processed',
      format: 'naira',
      table: 'refunds',
      dateColumn: 'created_at',
      aggregate: 'sum',
      valueColumn: 'amount',
      where: `status = 'processed'`,
    },
    {
      key: 'tailorPayouts',
      label: 'Tailor payouts',
      format: 'naira',
      table: 'tailor_payouts',
      dateColumn: '"createdAt"',
      aggregate: 'sum',
      valueColumn: 'amount',
      where: `status = 'paid'`,
    },
    {
      key: 'sellerPayouts',
      label: 'Seller payouts',
      format: 'naira',
      table: 'seller_payouts',
      dateColumn: '"createdAt"',
      aggregate: 'sum',
      valueColumn: 'amount',
      where: `status = 'paid'`,
    },
  ],
  orders: [
    {
      key: 'sewRequests',
      label: 'Sew requests posted',
      table: 'sew_requests',
      dateColumn: '"createdAt"',
    },
    { key: 'bids', label: 'Bids placed', table: 'bids', dateColumn: '"createdAt"' },
    {
      key: 'directRequests',
      label: 'Direct sew requests',
      table: 'direct_sew_requests',
      dateColumn: '"createdAt"',
    },
    { key: 'sewOrders', label: 'Sew orders started', table: 'jobs', dateColumn: '"createdAt"' },
    {
      key: 'marketplaceOrders',
      label: 'Marketplace orders paid',
      table: 'marketplace_orders',
      dateColumn: 'created_at',
      where: PAID_ORDER,
    },
    {
      key: 'rentals',
      label: 'Rentals booked',
      table: 'rentals',
      dateColumn: '"createdAt"',
      where: BOOKED_RENTAL,
    },
    {
      key: 'shipments',
      label: 'Deliveries requested',
      table: 'shipments',
      dateColumn: '"createdAt"',
      where: `status <> 'draft'`,
    },
  ],
  catalog: [
    {
      key: 'listings',
      label: 'Marketplace listings',
      table: 'market_listings',
      dateColumn: '"createdAt"',
    },
    {
      key: 'rentalItems',
      label: 'Rental items listed',
      table: 'rental_items',
      dateColumn: '"createdAt"',
    },
    { key: 'catalogs', label: 'Catalogs created', table: 'catalogs', dateColumn: '"createdAt"' },
  ],
  trust: [
    { key: 'reports', label: 'Reports filed', table: 'reports', dateColumn: 'created_at' },
    {
      key: 'supportTickets',
      label: 'Support tickets',
      table: 'support_tickets',
      dateColumn: 'created_at',
    },
    { key: 'disputes', label: 'Disputes opened', table: 'disputes', dateColumn: '"createdAt"' },
    { key: 'reviews', label: 'Order reviews', table: 'order_reviews', dateColumn: '"createdAt"' },
    {
      key: 'averageRating',
      label: 'Average review rating',
      format: 'rating',
      table: 'order_reviews',
      dateColumn: '"createdAt"',
      aggregate: 'avg',
      valueColumn: 'rating',
    },
  ],
  engagement: [
    { key: 'messages', label: 'Messages sent', table: 'messages', dateColumn: 'created_at' },
    { key: 'follows', label: 'Follows', table: 'follows', dateColumn: 'created_at' },
    { key: 'likes', label: 'Likes', table: 'likes', dateColumn: '"createdAt"' },
    { key: 'views', label: 'Views', table: 'views', dateColumn: '"createdAt"' },
    {
      key: 'partnerReads',
      label: 'Partner measurement reads',
      table: 'partner_access_logs',
      dateColumn: '"createdAt"',
    },
  ],
}

/** Every historical metric the dashboard charts, in display order. */
export const METRIC_CATALOG: MetricDefinition[] = (
  Object.entries(GROUPS) as [MetricGroup, Entry[]][]
).flatMap(([group, entries]) => entries.map((entry) => new MetricDefinition({ ...entry, group })))
