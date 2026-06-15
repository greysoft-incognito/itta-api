import { activityKind, activityTone, notificationHref } from 'src/app/support/notifications'

import { Resource } from 'resora'

/**
 * ActivityResource
 *
 * Mirrors the frontend `ActivityEvent` contract: the stored `type` maps to a
 * kind + icon tone, and the deep link is derived from the meta payload.
 */
export default class ActivityResource extends Resource {
    data () {
        const kind = activityKind(this.type as string)
        const meta = (this.resource.getAttribute?.('meta') ?? this.meta) as Record<string, unknown> | null

        return {
            id: this.id,
            kind,
            title: this.title,
            body: this.description ?? null,
            href: notificationHref(meta),
            iconTone: activityTone(kind),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}
