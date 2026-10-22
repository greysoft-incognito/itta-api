import { Bid } from '@app/models/Bid'
import { ClientProfile } from '@app/models/ClientProfile'
import { Design } from '@app/models/Design'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { TailorProfile } from '@app/models/TailorProfile'
import { View } from '@app/models/View'
import { netOf, providerCommissionBps } from './commission'

const DAY_MS = 24 * 60 * 60 * 1000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface MonthTotal {
  month: string
  jobs: number
  gross: number
  net: number
}

export interface BasicAnalytics {
  periodDays: number
  profileViews: number
  /** Views of the tailor's listings: clicks through from discovery. */
  listingViews: number
  requests: { received: number; accepted: number; conversion: number }
  bids: { placed: number; accepted: number; conversion: number }
  /** Completed-job earnings for the last 6 months, net of commission. */
  monthlyEarnings: MonthTotal[]
}

export interface FullAnalytics {
  /** Gross and net revenue for the last 12 months. */
  revenueByMonth: MonthTotal[]
  repeatClients: { clients: number; repeat: number; repeatJobShare: number }
  peakPeriods: {
    byWeekday: { day: string; jobs: number }[]
    byMonth: { month: string; jobs: number }[]
  }
  demographics: {
    gender: { label: string; clients: number }[]
    location: { label: string; clients: number }[]
  }
}

const ratio = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 1000 : 0
const monthKey = (date: Date) => date.toISOString().slice(0, 7)

/** The last `count` month keys (YYYY-MM), oldest first, ending this month. */
function recentMonths(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - index), 1),
    )

    return monthKey(date)
  })
}

/** When a completed job counts as earned: its delivery date, else its last update. */
const earnedAt = (job: Job) => new Date(job.deliveredDate ?? job.updatedAt)

function totalsByMonth(jobs: Job[], months: string[], feeBps: number): MonthTotal[] {
  const totals = new Map(months.map((month) => [month, { month, jobs: 0, gross: 0, net: 0 }]))

  for (const job of jobs) {
    const bucket = totals.get(monthKey(earnedAt(job)))

    if (!bucket) continue
    const price = Number(job.price ?? 0)

    bucket.jobs++
    bucket.gross += price
    bucket.net += netOf(price, feeBps)
  }

  return [...totals.values()]
}

function tally(values: (string | null | undefined)[], fallback: string) {
  const counts = new Map<string, number>()

  for (const value of values) {
    const label = value?.trim() || fallback

    counts.set(label, (counts.get(label) ?? 0) + 1)
  }

  return [...counts.entries()]
    .map(([label, clients]) => ({ label, clients }))
    .sort((a, b) => b.clients - a.clients)
}

async function completedJobs(profile: TailorProfile): Promise<Job[]> {
  return (await profile.jobs().where({ status: 'completed' }).getResults()).all()
}

/** Level 1: views, conversion and monthly earnings for the period. */
export async function basicAnalytics(
  profile: TailorProfile,
  periodDays = 30,
): Promise<BasicAnalytics> {
  const since = new Date(Date.now() - periodDays * DAY_MS)
  const designIds = (await Design.query().where({ userId: profile.userId }).get())
    .all()
    .map((design) => design.id)

  const [profileViews, listingViews, received, accepted, placed, won] = await Promise.all([
    View.query()
      .where({ viewableType: 'TailorProfile', viewableId: profile.id })
      .where('createdAt', '>=', since)
      .count(),
    designIds.length
      ? View.query()
          .where({ viewableType: 'Design' })
          .whereIn('viewableId', designIds)
          .where('createdAt', '>=', since)
          .count()
      : Promise.resolve(0),
    DirectSewRequest.query()
      .where({ providerId: profile.userId })
      .where('createdAt', '>=', since)
      .count(),
    DirectSewRequest.query()
      .where({ providerId: profile.userId, status: 'accepted' })
      .where('createdAt', '>=', since)
      .count(),
    Bid.query().where({ providerId: profile.id }).where('createdAt', '>=', since).count(),
    Bid.query()
      .where({ providerId: profile.id, status: 'accepted' })
      .where('createdAt', '>=', since)
      .count(),
  ])
  const feeBps = await providerCommissionBps(profile.userId, 'tailor', 'sew_job')

  return {
    periodDays,
    profileViews: Number(profileViews),
    listingViews: Number(listingViews),
    requests: {
      received: Number(received),
      accepted: Number(accepted),
      conversion: ratio(Number(accepted), Number(received)),
    },
    bids: {
      placed: Number(placed),
      accepted: Number(won),
      conversion: ratio(Number(won), Number(placed)),
    },
    monthlyEarnings: totalsByMonth(await completedJobs(profile), recentMonths(6), feeBps),
  }
}

/** Level 2: revenue trend, repeat clients, peak periods and client demographics. */
export async function fullAnalytics(profile: TailorProfile): Promise<FullAnalytics> {
  const jobs = await completedJobs(profile)
  const feeBps = await providerCommissionBps(profile.userId, 'tailor', 'sew_job')

  const jobsPerClient = new Map<string, number>()

  for (const job of jobs) {
    if (job.clientId) jobsPerClient.set(job.clientId, (jobsPerClient.get(job.clientId) ?? 0) + 1)
  }

  const repeatJobs = [...jobsPerClient.values()].filter((n) => n > 1).reduce((a, n) => a + n, 0)
  const clientIds = [...jobsPerClient.keys()]
  const clients = clientIds.length
    ? (await ClientProfile.query().whereIn('id', clientIds).get()).all()
    : []

  const byWeekday = WEEKDAYS.map((day) => ({ day, jobs: 0 }))
  const byMonth = recentMonths(12).map((month) => ({ month, jobs: 0 }))

  for (const job of jobs) {
    const created = new Date(job.createdAt)

    byWeekday[created.getUTCDay()]!.jobs++
    const bucket = byMonth.find((entry) => entry.month === monthKey(created))

    if (bucket) bucket.jobs++
  }

  return {
    revenueByMonth: totalsByMonth(jobs, recentMonths(12), feeBps),
    repeatClients: {
      clients: jobsPerClient.size,
      repeat: [...jobsPerClient.values()].filter((n) => n > 1).length,
      repeatJobShare: ratio(repeatJobs, jobs.length),
    },
    peakPeriods: { byWeekday, byMonth },
    demographics: {
      gender: tally(
        clients.map((client) => client.gender),
        'Not set',
      ),
      location: tally(
        clients.map((client) => client.location),
        'Not set',
      ),
    },
  }
}
