import { Activity } from '@app/models/Activity'
import { UserNotification } from '@app/models/UserNotification'

interface NotifyInput {
    userId: string
    type: string
    title: string
    description?: string | null
    actionLink?: string | null
    meta?: Record<string, unknown> | null
    /** When set, a repeat emission for the same (user, key) is a no-op. */
    dedupeKey?: string | null
}

/**
 * Emit a notification from a domain service, idempotently. With a `dedupeKey`,
 * a retry of the same event returns the existing notification instead of
 * creating a duplicate (and so never inflates unread counts).
 */
export async function notify (input: NotifyInput): Promise<UserNotification> {
    if (input.dedupeKey) {
        const existing = await UserNotification.query()
            .where({ userId: input.userId, dedupeKey: input.dedupeKey })
            .first()
        if (existing) return existing
    }

    return new UserNotification().fill({
        userId: input.userId,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        actionLink: input.actionLink ?? null,
        meta: input.meta ?? null,
        dedupeKey: input.dedupeKey ?? null,
    }).save()
}

interface ActivityInput {
    userId: string
    type: string
    title: string
    description?: string | null
    icon?: string | null
    meta?: Record<string, unknown> | null
    dedupeKey?: string | null
}

/** Record an activity event idempotently (see {@link notify}). */
export async function recordActivity (input: ActivityInput): Promise<Activity> {
    if (input.dedupeKey) {
        const existing = await Activity.query()
            .where({ userId: input.userId, dedupeKey: input.dedupeKey })
            .first()
        if (existing) return existing
    }

    return new Activity().fill({
        userId: input.userId,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        icon: input.icon ?? null,
        meta: input.meta ?? null,
        dedupeKey: input.dedupeKey ?? null,
    }).save()
}
