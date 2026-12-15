import { Job } from '@app/models/Job'
import { SewOrderPayments } from './sew-order-payments'
import { deadlineState } from './orders'
import { recomputeProviderReliability } from './reliability'

export interface SweepSummary {
  providersRecomputed: number
  overdueOrders: number
  expiredUnpaidOrders: number
}

/**
 * Periodic maintenance pass over orders: cancel sew orders left unpaid past the
 * payment window, recompute every active tailor's reliability (catching any
 * drift independent of the on-completion recompute) and report how many active
 * orders are past their hard stop. Triggered by an
 * external scheduler hitting the admin sweep endpoint.
 */
export async function sweepOrders(now: number = Date.now()): Promise<SweepSummary> {
  const expiredUnpaidOrders = await SewOrderPayments.expireUnpaid(now)
  const completed = await Job.query().where({ status: 'completed' }).get()
  const providerIds = new Set<string>()

  for (const order of completed.all()) {
    if (order.providerId) providerIds.add(order.providerId)
  }
  for (const providerId of providerIds) await recomputeProviderReliability(providerId)

  const active = await Job.query().where({ status: 'active' }).get()
  let overdueOrders = 0

  for (const order of active.all()) {
    if (order.hardStopDate && deadlineState(order.hardStopDate, null, now) === 'overdue')
      overdueOrders += 1
  }

  return { providersRecomputed: providerIds.size, overdueOrders, expiredUnpaidOrders }
}
