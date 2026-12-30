import { DesignReference } from '@app/models/DirectSewRequest'
import type { RequestedDesign } from 'src/app/support/requested-designs'
import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * TailorInboxResource
 *
 * Tailor-facing view of a direct sew request, mirroring the frontend
 * `TailorInboxItem`: the design reference is flattened to a summary, the budget
 * to a single amount, and the measurement snapshot to label + completion.
 */
export default class TailorInboxResource extends Resource {
  static DAY_MS = 24 * 60 * 60 * 1000

  data() {
    const client = this.resource.getAttribute?.('client') as
      { getAttribute?: (k: string) => unknown; name?: string } | undefined
    const design = (this.resource.getAttribute?.('design') ?? null) as RequestedDesign | null
    const name = String(client?.getAttribute?.('name') ?? client?.name ?? '')

    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      clientId: this.clientId,
      clientName: name,
      clientInitials: this.initialsOf(name),
      designSummary: this.summarize(this.designReference as DesignReference, design),
      design,
      fabricHandling: this.fabricHandling,
      fabric: this.fabric ?? null,
      budget: Number(this.budgetAmount ?? 0),
      // The tailor must send a `price` when accepting (open budget or shipped abroad).
      needsQuote: this.resource.needsQuote?.() ?? false,
      desiredDeliveryDays: this.deliveryDays(this.desiredDeliveryDate, this.createdAt),
      measurementProfileLabel: this.snapshotLabel ?? null,
      measurementCompletion: Number(this.snapshotCompleteness ?? 0),
      notes: this.notes ?? null,
      shipping: this.shipping ?? null,
      styleEvent: this.styleEvent ?? null,
      status: this.inboxStatus(String(this.status), this.providerRepliedAt),
      replyMessage: this.providerReplyMessage ?? null,
      orderId: this.orderId ?? null,
      createdAt: this.createdAt,
    }
  }

  initialsOf(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
  }

  /** A short, human-readable summary of what the client wants made. */
  summarize(
    reference: DesignReference | null | undefined,
    design: RequestedDesign | null = null,
  ): string {
    if (design?.title) return design.title

    if (!reference) return 'Custom request'

    if (reference.description) return reference.description

    if (reference.fashionId) return `Design ${reference.fashionId}`

    if (reference.designId) return 'Catalog design'

    if (reference.photos?.length) return 'Photo reference'

    return 'Custom request'
  }

  /** Whole days from creation to the desired delivery date (0 when unset). */
  deliveryDays(desired: unknown, createdAt: unknown): number {
    if (!desired) return 0
    const target = new Date(desired as string).getTime()
    const from = createdAt ? new Date(createdAt as string).getTime() : Date.now()

    if (Number.isNaN(target) || Number.isNaN(from)) return 0

    return Math.max(0, Math.ceil((target - from) / TailorInboxResource.DAY_MS))
  }

  /** Map the canonical status to the tailor inbox's vocabulary. */
  inboxStatus(status: string, repliedAt: unknown): string {
    if (status === 'pending') return repliedAt ? 'replied' : 'new'

    if (status === 'cancelled') return 'declined'

    return status
  }
}
