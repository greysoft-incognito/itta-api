import { Resource } from 'resora'
import type { TailorProfile } from '@app/models/TailorProfile'
import type { User } from '@app/models/User'
import { resolveFashionId } from 'src/core/utils'

/**
 * DirectSewRequestResource
 *
 * Client-facing view of a direct sew request, mirroring the frontend
 * `SewRequest` contract plus the captured measurement snapshot.
 */
export default class DirectSewRequestResource extends Resource {
  data() {
    const provider = this.resource.getAttribute?.('provider') as User | null | undefined
    const tailor = provider?.getAttribute('tailorProfile') as TailorProfile | null | undefined

    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      clientId: this.clientId,
      providerId: this.providerId,
      // The tailor's profile id, what `/tailors/:tailor` takes.
      tailorId: tailor?.id ?? null,
      tailorName: (provider?.getAttribute('name') as string | undefined) ?? null,
      orderId: this.orderId ?? null,
      designReference: this.designReference ?? null,
      design: this.resource.getAttribute?.('design') ?? null,
      measurementProfileId: this.measurementProfileId ?? null,
      measurementSnapshot: {
        label: this.snapshotLabel ?? null,
        completeness: Number(this.snapshotCompleteness ?? 0),
        values: this.snapshotValues ?? {},
      },
      fabricHandling: this.fabricHandling,
      fabric: this.fabric ?? null,
      budget: { kind: this.budgetKind, amount: this.budgetAmount ?? null },
      desiredDeliveryDate: this.desiredDeliveryDate ?? null,
      notes: this.notes ?? null,
      shipping: this.shipping ?? null,
      styleEvent: this.styleEvent ?? null,
      deliveryAddressId: this.deliveryAddressId ?? null,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
