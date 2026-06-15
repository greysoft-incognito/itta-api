import { Job } from '@app/models/Job'
import { deadlineState } from './orders'
import { recomputeCreatorReliability } from './reliability'

export interface SweepSummary {
    creatorsRecomputed: number
    overdueOrders: number
}

/**
 * Periodic maintenance pass over orders: recompute every active creator's
 * reliability (catching any drift independent of the on-completion recompute)
 * and report how many active orders are past their hard stop. Triggered by an
 * external scheduler hitting the admin sweep endpoint.
 */
export async function sweepOrders (now: number = Date.now()): Promise<SweepSummary> {
    const completed = await Job.query().where({ status: 'completed' }).get()
    const creatorIds = new Set<string>()
    for (const order of completed.all()) {
        if (order.creatorId) creatorIds.add(order.creatorId)
    }
    for (const creatorId of creatorIds) await recomputeCreatorReliability(creatorId)

    const active = await Job.query().where({ status: 'active' }).get()
    let overdueOrders = 0
    for (const order of active.all()) {
        if (order.hardStopDate && deadlineState(order.hardStopDate, null, now) === 'overdue') overdueOrders += 1
    }

    return { creatorsRecomputed: creatorIds.size, overdueOrders }
}
