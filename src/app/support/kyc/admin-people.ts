import { DB } from '@arkstack/database'
import { User } from '@app/models/User'

/** One person in the admin KYC queue, with their records rolled up. */
export interface KycPerson {
  userId: string
  name: string
  email: string | null
  /** KYC records across the person's profiles (one per client/tailor/seller profile). */
  records: number
  /** Of those, how many await review. */
  pending: number
  latestSubmittedAt: string | null
  /** The record to open: the latest pending one, else the latest. */
  kycId: string
}

const STATUSES = ['pending', 'verified', 'rejected', 'unverified']

/**
 * KYC records joined to the user who owns their profile. A record belongs to a
 * profile (polymorphic), and a person can hold several, so this is the per-user view.
 */
const RECORDS = `
  select k.id, k.status, k.submitted_at, p.user_id
  from kyc_profiles k
  join (
    select id, user_id, 'ClientProfile' as type from client_profiles
    union all select id, user_id, 'TailorProfile' from tailor_profiles
    union all select id, user_id, 'SellerProfile' from seller_profiles
  ) p on p.id = k.owner_id and p.type = k.owner_type`

/**
 * People with KYC records, those with something pending first, then by latest
 * submission. With `status`, only people holding at least one record in it.
 */
export async function kycPeople(
  status: string | null,
  page: number,
  perPage: number,
): Promise<{ people: KycPerson[]; total: number }> {
  const filter = status && STATUSES.includes(status) ? status : null
  const rows = (
    await DB.raw(
      `with records as (${RECORDS}),
    people as (
      select user_id,
        count(*)::int as records,
        (count(*) filter (where status = 'pending'))::int as pending,
        max(submitted_at) as latest_submitted_at,
        (array_agg(id order by (status = 'pending') desc, submitted_at desc nulls last))[1] as kyc_id
      from records
      group by user_id
      having ?::text is null or count(*) filter (where status = ?::text) > 0
    )
    select *, (count(*) over ())::int as total from people
    order by (pending > 0) desc, latest_submitted_at desc nulls last
    limit ? offset ?`,
      [filter, filter, perPage, (page - 1) * perPage],
    )
  ).all() as unknown as Array<{
    user_id: string
    records: number
    pending: number
    latest_submitted_at: string | Date | null
    kyc_id: string
    total: number
  }>

  const users = rows.length
    ? (
        await User.query()
          .whereIn(
            'id',
            rows.map((row) => row.user_id),
          )
          .get()
      ).all()
    : []
  const byId = new Map(users.map((user) => [user.id, user]))

  return {
    total: rows[0]?.total ?? 0,
    people: rows.map((row) => {
      const user = byId.get(row.user_id)

      return {
        userId: row.user_id,
        name: user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : 'Unknown user',
        email: user?.email ?? null,
        records: row.records,
        pending: row.pending,
        latestSubmittedAt: row.latest_submitted_at
          ? new Date(row.latest_submitted_at).toISOString()
          : null,
        kycId: row.kyc_id,
      }
    }),
  }
}

/** Every KYC record the user behind a profile holds, oldest profile first. */
export async function kycRecordsOfUser(userId: string) {
  return (
    await DB.raw(
      `with records as (${RECORDS})
    select r.id, k.owner_type, k.tier, k.status, k.submitted_at, k.verified_at
    from records r join kyc_profiles k on k.id = r.id
    where r.user_id = ?
    order by k.created_at asc`,
      [userId],
    )
  ).all() as unknown as Array<{
    id: string
    owner_type: string
    tier: number
    status: string
    submitted_at: string | Date | null
    verified_at: string | Date | null
  }>
}
