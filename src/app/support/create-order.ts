import { MILESTONE_STAGES, addDays, defaultHardStopDate } from './orders'

import { Job } from '@app/models/Job'
import { OrderMilestone } from '@app/models/OrderMilestone'

export interface CreateOrderInput {
    title: string
    price: number | null
    clientProfileId: string | null
    tailorProfileId: string
    clientName: string | null
    providerName: string | null
    promisedDays: number
    hardStopDate?: string | null
    postId?: string | null
    selectedBidId?: string | null
    /**
     * Delivery, quoted and locked at acceptance (§8.z). All three are nullable:
     * a client may not have an address yet, and acceptance — the app's primary
     * conversion — must not fail for want of one.
     */
    deliveryAddressId?: string | null
    deliveryAddress?: Record<string, unknown> | null
    deliveryFee?: number | null
}

/**
 * Create a canonical order with its full milestone set. Scheduling is snapshotted
 * at creation: the promised date (and its immutable original) come from the
 * accepted terms; the hard stop falls back to an auto grace window when the
 * client did not set one. Call inside the acceptance transaction.
 */
export async function createOrder (input: CreateOrderInput): Promise<Job> {
    const startedAt = new Date().toISOString()
    const promisedDate = addDays(startedAt, Math.max(1, input.promisedDays))
    const hardStopDate = input.hardStopDate ?? defaultHardStopDate(startedAt, promisedDate)

    const order = await new Job().fill({
        title: input.title || 'New sew job',
        status: 'active',
        currentStage: 'request-accepted',
        price: input.price,
        postId: input.postId ?? null,
        selectedBidId: input.selectedBidId ?? null,
        clientId: input.clientProfileId,
        providerId: input.tailorProfileId,
        clientName: input.clientName,
        providerName: input.providerName,
        durationDays: input.promisedDays,
        etaDays: input.promisedDays,
        startDate: startedAt,
        dueDate: promisedDate,
        promisedDate,
        originalPromisedDate: promisedDate,
        hardStopDate,
        progress: 0,
        progressUpdates: [],
        deliveryAddressId: input.deliveryAddressId ?? null,
        deliveryAddress: input.deliveryAddress ?? null,
        deliveryFee: input.deliveryFee ?? null,
    }).save()

    let position = 0
    for (const { stage, label } of MILESTONE_STAGES) {
        const reached = stage === 'request-accepted'
        await new OrderMilestone().fill({
            orderId: order.id,
            stage,
            label,
            position: position++,
            reachedAt: reached ? startedAt : null,
            note: reached ? 'Your request was accepted.' : null,
            photos: [],
        }).save()
    }

    return order
}
