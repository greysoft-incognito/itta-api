import { iconToneFor, notificationHref, notificationKind } from 'src/app/support/notifications'

import { Resource } from 'resora'

/**
 * NotificationResource
 *
 * Mirrors the frontend `Notification` contract. The stored `type` maps to a
 * kind + icon tone; the deep link comes from the stored action link or the meta
 * payload. Legacy fields (`type`, `meta`) are retained for back-compat.
 */
export default class NotificationResource extends Resource {
    data () {
        const kind = notificationKind(this.type as string)
        const meta = (this.resource.getAttribute?.('meta') ?? this.meta) as Record<string, unknown> | null

        return {
            id: this.id,
            kind,
            recipientRole: this.recipientRole ?? null,
            title: this.title,
            body: this.description ?? null,
            href: this.actionLink ?? notificationHref(meta),
            read: Boolean(this.readAt),
            iconTone: iconToneFor(kind),
            topic: (this.topic ?? this.type) ?? null,
            type: this.type ?? null,
            meta: meta ?? null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
