import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * DirectSewRequestResource
 *
 * Client-facing view of a direct sew request, mirroring the frontend
 * `SewRequest` contract plus the captured measurement snapshot.
 */
export default class DirectSewRequestResource extends Resource {
  data() {
    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      clientId: this.clientId,
      providerId: this.providerId,
      designReference: this.designReference ?? null,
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
