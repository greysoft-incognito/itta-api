import { Resource } from 'resora'
import { deadlineState } from 'src/app/support/orders'
import { resolveFashionId } from 'src/core/utils'

/**
 * OrderResource
 *
 * Mirrors the frontend `Order` contract: snapshotted commercial terms, the
 * ordered milestone set, the extension audit trail, and a server-computed
 * deadline state.
 */
export default class OrderResource extends Resource {
  data() {
    const milestones = (this.resource.getAttribute?.('milestones') ?? []) as unknown[]
    const extensions = (this.resource.getAttribute?.('extensions') ?? []) as unknown[]
    const hardStop = (this.hardStopDate ?? null) as string | null
    const delivered = (this.deliveredDate ?? null) as string | null

    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      sewRequestId: this.postId ?? null,
      directRequest: this.directRequestData(),
      clientId: this.clientId ?? null,
      providerId: this.providerId ?? null,
      providerName: this.providerName ?? null,
      tailorAvatarInitials: this.initialsOf(String(this.providerName ?? '')),
      // Tailor's avatar URL, hydrated by the controller (null if unset).
      tailorAvatar: (this.resource.getAttribute?.('tailorAvatar') ?? null) as string | null,
      title: this.title,
      // Picture of the requested piece, hydrated by the controller (null when it has none).
      imageUrl: (this.resource.getAttribute?.('imageUrl') ?? null) as string | null,
      price: this.price ?? null,
      status: this.status,
      currentStage: this.currentStage ?? 'request-accepted',
      // Whether the client has already left a review (drives the review CTA).
      reviewed: Boolean(this.resource.getAttribute?.('review')),
      milestones: milestones.map((milestone) => this.milestoneData(milestone)),
      startedAt: this.startDate ?? null,
      etaDays: this.etaDays ?? null,
      promisedDate: this.promisedDate ?? null,
      originalPromisedDate: this.originalPromisedDate ?? null,
      hardStopDate: hardStop,
      deliveredDate: delivered,
      // Locked at bid acceptance; null when the client had no address yet.
      deliveryAddressId: this.deliveryAddressId ?? null,
      deliveryAddress: this.deliveryAddress ?? null,
      deliveryFee: this.deliveryFee ?? null,
      // What the client pays to start the order, and when they paid it.
      amountDue: Number(this.price ?? 0) + Number(this.deliveryFee ?? 0),
      paidAt: this.paidAt ?? null,
      deadlineState: hardStop ? deadlineState(hardStop, delivered) : null,
      extensions: extensions.map((extension) => this.extensionData(extension)),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }

  /** The direct request's fabric choice and its purchase, loaded on detail. */
  directRequestData() {
    const request = this.resource.getAttribute?.('directRequest')

    if (!request) return null

    const fabricOrder = this.read(request, 'fabricOrder')

    return {
      id: this.read(request, 'id'),
      fabricHandling: this.read(request, 'fabricHandling'),
      fabric: this.read(request, 'fabric') ?? null,
      fabricOrder: fabricOrder
        ? { id: this.read(fabricOrder, 'id'), status: this.read(fabricOrder, 'status') }
        : null,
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

  read(model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } | Record<string, unknown>

    return (
      (record as { getAttribute?: (k: string) => unknown }).getAttribute?.(key) ??
      (record as Record<string, unknown>)[key]
    )
  }

  milestoneData(milestone: unknown) {
    return {
      stage: this.read(milestone, 'stage'),
      label: this.read(milestone, 'label'),
      reachedAt: this.read(milestone, 'reachedAt') ?? null,
      note: this.read(milestone, 'note') ?? null,
      // Hydrated attached-photo URLs (loaded on detail), falling back to the column.
      photos: this.milestonePhotos(milestone),
    }
  }

  /** Hydrated milestone photo URLs, falling back to the legacy/seed column. */
  private milestonePhotos(milestone: unknown): string[] {
    const hydrated = this.read(milestone, 'photoUrls') as string[] | undefined

    return hydrated && hydrated.length
      ? hydrated
      : ((this.read(milestone, 'photos') as string[]) ?? [])
  }

  extensionData(extension: unknown) {
    return {
      id: this.read(extension, 'id'),
      orderId: this.read(extension, 'orderId'),
      fromPromisedDate: this.read(extension, 'fromPromisedDate') ?? null,
      toPromisedDate: this.read(extension, 'toPromisedDate') ?? null,
      reason: this.read(extension, 'reason') ?? null,
      status: this.read(extension, 'status'),
      requestedAt: this.read(extension, 'createdAt') ?? null,
      respondedAt: this.read(extension, 'respondedAt') ?? null,
      sewerNote: this.read(extension, 'sewerNote') ?? null,
      newHardStopDate: this.read(extension, 'newHardStopDate') ?? null,
    }
  }
}
