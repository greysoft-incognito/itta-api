import { DB } from '@arkstack/database'

interface BreakdownSource {
  key: string
  label: string
  table: string
  /** SQL expression each row is grouped by (constant). */
  dimension: string
  where?: string
}

export interface MetricBreakdown {
  key: string
  label: string
  items: Array<{ label: string; value: number }>
}

const SOURCES: BreakdownSource[] = [
  { key: 'usersByRole', label: 'Accounts by role', table: 'users', dimension: 'role::text' },
  { key: 'sewOrdersByStatus', label: 'Sew orders by status', table: 'jobs', dimension: 'status' },
  {
    key: 'marketplaceOrdersByStatus',
    label: 'Marketplace orders by status',
    table: 'marketplace_orders',
    dimension: 'status',
  },
  { key: 'rentalsByStatus', label: 'Rentals by status', table: 'rentals', dimension: 'status' },
  {
    key: 'shipmentsByStatus',
    label: 'Deliveries by status',
    table: 'shipments',
    dimension: 'status',
  },
  {
    key: 'sewRequestsByStatus',
    label: 'Sew requests by status',
    table: 'sew_requests',
    dimension: 'status',
  },
  {
    key: 'subscriptionsByStatus',
    label: 'Subscriptions by status',
    table: 'subscriptions',
    dimension: 'status',
  },
  { key: 'kycByStatus', label: 'KYC by status', table: 'kyc_profiles', dimension: 'status' },
  { key: 'disputesByStatus', label: 'Disputes by status', table: 'disputes', dimension: 'status' },
  {
    key: 'disputesByCategory',
    label: 'Disputes by category',
    table: 'disputes',
    dimension: 'category',
  },
  { key: 'reportsByReason', label: 'Reports by reason', table: 'reports', dimension: 'reason' },
  {
    key: 'ticketsByCategory',
    label: 'Support tickets by category',
    table: 'support_tickets',
    dimension: 'category',
  },
  {
    key: 'listingsByCategory',
    label: 'Live listings by category',
    table: 'market_listings',
    dimension: 'category',
    where: 'taken_down_at is null',
  },
  {
    key: 'tailorsByLocation',
    label: 'Tailors by location',
    table: 'tailor_profiles',
    dimension: 'location',
  },
  { key: 'ridersByCity', label: 'Riders by city', table: 'riders', dimension: 'city' },
  {
    key: 'reviewRatings',
    label: 'Order reviews by rating',
    table: 'order_reviews',
    dimension: `rating::text || '★'`,
  },
]

/** Largest groups kept per breakdown; the rest fold into "Other". */
const TOP = 8

/**
 * Current distributions (by status, role, category, place) for the dashboard.
 * Each breakdown is one grouped query that returns at most {@link TOP} + 1 rows.
 */
export class MetricBreakdowns {
  async all(): Promise<MetricBreakdown[]> {
    return Promise.all(SOURCES.map((source) => this.run(source)))
  }

  private async run(source: BreakdownSource): Promise<MetricBreakdown> {
    const where = source.where ? `where ${source.where}` : ''
    const rows = (
      await DB.raw(
        `with grouped as (
          select coalesce(nullif(${source.dimension}, ''), 'Unspecified') as label, count(*)::int as value
          from ${source.table} ${where}
          group by 1
        ),
        ranked as (
          select label, value, row_number() over (order by value desc, label) as rank from grouped
        )
        select case when rank <= ${TOP} then label else 'Other' end as label, sum(value)::int as value
        from ranked
        group by 1
        order by (case when rank <= ${TOP} then label else 'Other' end) = 'Other', 2 desc`,
      )
    ).all() as unknown as Array<{ label: string; value: number }>

    return {
      key: source.key,
      label: source.label,
      items: rows.map((row) => ({ label: row.label, value: Number(row.value) })),
    }
  }
}
