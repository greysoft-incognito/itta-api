export type NotificationKind = 'milestone' | 'bid' | 'request' | 'message' | 'system' | 'order'
export type IconTone = 'gold' | 'teal' | 'coral' | 'navy'

export type ActivityKind =
  | 'bid-received'
  | 'milestone-reached'
  | 'order-accepted'
  | 'order-completed'
  | 'design-saved'
  | 'tailor-followed'
  | 'post-new-bid'
  | 'review-published'

/** Map a stored notification `type` to the app's notification kind. */
export function notificationKind(type: string | null | undefined): NotificationKind {
  const value = String(type ?? '').toLowerCase()

  if (value.includes('message')) return 'message'

  if (value.includes('request')) return 'request'

  if (value.includes('bid')) return 'bid'

  if (value.includes('milestone') || value.includes('job') || value.includes('delivery'))
    return 'milestone'

  if (
    value.includes('review') ||
    value.includes('order') ||
    value.includes('extension') ||
    value.includes('accept')
  )
    return 'order'

  return 'system'
}

const NOTIFICATION_TONES: Record<NotificationKind, IconTone> = {
  milestone: 'gold',
  bid: 'teal',
  request: 'gold',
  message: 'navy',
  order: 'teal',
  system: 'coral',
}

export function iconToneFor(kind: NotificationKind): IconTone {
  return NOTIFICATION_TONES[kind]
}

/**
 * Derive a deep link from a notification's meta payload. `recipientRole` picks the
 * route of a sew request whose payload carries no `side`.
 */
export function notificationHref(
  meta: Record<string, unknown> | null | undefined,
  recipientRole?: string | null,
): string | null {
  if (!meta) return null

  // `side` ('client' | 'provider') is the recipient's role for this entity, set at
  // record time. It picks the role-specific route; without it we emit the legacy
  // role-agnostic form and let the client map it (back-compat with old rows).
  const side = meta.side === 'provider' ? 'provider' : meta.side === 'client' ? 'client' : null

  const orderId = (meta.orderId ?? (meta.contextType === 'order' ? meta.contextId : null)) as
    string | null

  if (orderId) {
    if (side === 'provider') return `/tailor/jobs/${orderId}`

    if (side === 'client') return `/client/orders/${orderId}`

    return `/orders/${orderId}`
  }

  if (meta.postId) {
    if (side === 'provider') return `/tailor/sew-posts/${meta.postId}`

    if (side === 'client') return `/client/posts/${meta.postId}`

    return `/sew-posts/${meta.postId}`
  }

  if (meta.requestId) {
    if (side === 'provider' || recipientRole === 'tailor')
      return `/tailor/requests/${meta.requestId}`

    // Clients follow a direct request from their list; it has no page of its own.
    if (side === 'client' || recipientRole === 'client') return '/client/my-requests?tab=direct'

    return `/requests/${meta.requestId}`
  }

  return null
}

/** Map a stored activity `type` to the app's activity kind. */
export function activityKind(type: string | null | undefined): ActivityKind {
  const value = String(type ?? '').toLowerCase()

  if (value.includes('bid_received') || value.includes('bid received')) return 'bid-received'

  if (value.includes('bid')) return 'post-new-bid'

  if (value.includes('complete')) return 'order-completed'

  if (value.includes('accept')) return 'order-accepted'

  if (value.includes('review')) return 'review-published'

  if (value.includes('follow')) return 'tailor-followed'

  if (value.includes('saved') || value.includes('design')) return 'design-saved'

  return 'milestone-reached'
}

const ACTIVITY_TONES: Record<string, IconTone> = {
  'bid-received': 'teal',
  'post-new-bid': 'teal',
  'milestone-reached': 'gold',
  'order-accepted': 'teal',
  'order-completed': 'gold',
  'design-saved': 'coral',
  'tailor-followed': 'navy',
  'review-published': 'gold',
}

export function activityTone(kind: ActivityKind): IconTone {
  return ACTIVITY_TONES[kind] ?? 'navy'
}

/** Notification preference categories and channels, with all-on defaults. */
export const PREFERENCE_CATEGORIES: NotificationKind[] = [
  'milestone',
  'bid',
  'request',
  'message',
  'order',
  'system',
]
export const PREFERENCE_CHANNELS = ['in_app', 'push', 'email'] as const
export type PreferenceChannel = (typeof PREFERENCE_CHANNELS)[number]
export type NotificationPreferences = Record<string, Record<string, boolean>>

export function defaultPreferences(): NotificationPreferences {
  const prefs: NotificationPreferences = {}

  for (const category of PREFERENCE_CATEGORIES) {
    prefs[category] = { in_app: true, push: category !== 'system', email: false }
  }

  return prefs
}
