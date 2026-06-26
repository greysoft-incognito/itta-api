import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { Job } from '@app/models/Job'

export interface OrderParticipants {
    clientUserId: string | null
    providerUserId: string | null
}

/**
 * Resolve an order's client/tailor *profile* ids (what the Job stores) to their
 * owning *user* ids. Notifications, activity, and gamification are all keyed by
 * user, so domain flows that touch an order need this mapping to reach the other
 * party.
 */
export async function orderParticipantUserIds (order: Job): Promise<OrderParticipants> {
    const [clientProfile, tailorProfile] = await Promise.all([
        order.clientId ? ClientProfile.query().find(order.clientId) : Promise.resolve(null),
        order.providerId ? TailorProfile.query().find(order.providerId) : Promise.resolve(null),
    ])

    return {
        clientUserId: (clientProfile?.userId as string | undefined) ?? null,
        providerUserId: (tailorProfile?.userId as string | undefined) ?? null,
    }
}
