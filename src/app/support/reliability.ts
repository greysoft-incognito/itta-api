import { reliabilityDelta, reliabilityFromDeltas } from './orders'

import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import { OrderExtension } from '@app/models/OrderExtension'

/**
 * Recompute and persist a creator's reliability score from all their completed
 * orders. Each order contributes a delta based on delivery vs. its (live)
 * promised date and hard stop, with a penalty for serial approved extensions.
 */
export async function recomputeCreatorReliability (creatorProfileId: string): Promise<number> {
    const orders = await Job.query().where({ creatorId: creatorProfileId, status: 'completed' }).get()

    const deltas: number[] = []
    for (const order of orders.all()) {
        if (!order.deliveredDate || !order.promisedDate || !order.hardStopDate) continue

        const grantedExtensions = Number(
            await OrderExtension.query().where({ orderId: order.id, status: 'approved' }).count(),
        )
        deltas.push(reliabilityDelta(order.promisedDate, order.hardStopDate, order.deliveredDate, grantedExtensions))
    }

    const score = reliabilityFromDeltas(deltas)
    const profile = await CreatorProfile.query().find(creatorProfileId)
    if (profile) await profile.fill({ reliabilityScore: score }).save()

    return score
}
