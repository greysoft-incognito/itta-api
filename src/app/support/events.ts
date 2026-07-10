import { Activity } from '@app/models/Activity'
import { UserNotification } from '@app/models/UserNotification'

interface NotifyInput {
    userId: string
    type: string
    title: string
    description?: string | null
    actionLink?: string | null
    meta?: Record<string, unknown> | null
    /**
     * Stable template key the frontend groups on (e.g. `bid.received`). Defaults
     * to `type` when omitted, so grouping works without touching every callsite.
     */
    topic?: string | null
    /**
     * The profile role this notification belongs to (`client` | `tailor` |
     * `seller`), so a person's stream can be scoped per active profile (§8.v).
     * Omit / null for account-level events (identity, security) that must surface
     * on every profile.
     */
    recipientRole?: string | null
    /** When set, a repeat emission for the same (user, key) is a no-op. */
    dedupeKey?: string | null
}

/**
 * Emit a notification from a domain service, idempotently. With a `dedupeKey`,
 * a retry of the same event returns the existing notification instead of
 * creating a duplicate (and so never inflates unread counts).
 */
export async function notify (input: NotifyInput): Promise<UserNotification> {
    const values = {
        userId: input.userId,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        actionLink: input.actionLink ?? null,
        meta: input.meta ?? null,
        topic: input.topic ?? input.type ?? null,
        recipientRole: input.recipientRole ?? null,
        dedupeKey: input.dedupeKey ?? null,
    }

    // With a dedupeKey, a repeat emission returns the existing row instead of a duplicate.
    if (input.dedupeKey) {
        return UserNotification.query().firstOrCreate({ userId: input.userId, dedupeKey: input.dedupeKey }, values)
    }

    return new UserNotification().fill(values).save()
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
    const values = {
        userId: input.userId,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        icon: input.icon ?? null,
        meta: input.meta ?? null,
        dedupeKey: input.dedupeKey ?? null,
    }

    if (input.dedupeKey) {
        return Activity.query().firstOrCreate({ userId: input.userId, dedupeKey: input.dedupeKey }, values)
    }

    return new Activity().fill(values).save()
}
