import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'

export interface OrderParticipants {
    clientUserId: string | null
    creatorUserId: string | null
}

/**
 * Resolve an order's client/creator *profile* ids (what the Job stores) to their
 * owning *user* ids. Notifications, activity, and gamification are all keyed by
 * user, so domain flows that touch an order need this mapping to reach the other
 * party.
 */
export async function orderParticipantUserIds (order: Job): Promise<OrderParticipants> {
    const [clientProfile, creatorProfile] = await Promise.all([
        order.clientId ? ClientProfile.query().find(order.clientId) : Promise.resolve(null),
        order.creatorId ? CreatorProfile.query().find(order.creatorId) : Promise.resolve(null),
    ])

    return {
        clientUserId: (clientProfile?.userId as string | undefined) ?? null,
        creatorUserId: (creatorProfile?.userId as string | undefined) ?? null,
    }
}
