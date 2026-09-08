import { Resource } from 'resora'
import { completenessOf } from 'src/app/support/measurement-zones'

/**
 * MeasurementResource
 *
 * Mirrors the frontend `MeasurementProfile` contract. `values` holds partial
 * body-zone measurements in centimetres; `completeness` is computed server-side
 * (0–100) so the client never has to derive it.
 */
export default class MeasurementResource extends Resource {
  data() {
    const values = (this.resource.getAttribute?.('values') ?? this.values ?? {}) as Record<
      string,
      number
    >

    return {
      id: this.id,
      clientId: this.userId,
      label: this.label,
      isDefault: Boolean(this.isDefault),
      values,
      unitPreference: this.unitPreference ?? 'cm',
      completeness: completenessOf(values),
      // §8.n: which of these numbers came from the photo estimator rather than
      // a tape. The client sees it on their own profile; §8.aa forwards it to
      // the tailor, who is the one cutting cloth against it.
      estimatedZones: (this.estimatedZones ?? []) as string[],
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}
