import { CastMap, Model } from 'arkormx'
import { MeasurementFactory } from 'src/database/factories/MeasurementFactory'

export class Measurement extends Model {
  protected static factoryClass = MeasurementFactory
  declare id: string
  declare userId: string
  declare label: string
  declare values: Record<string, number>
  declare isDefault: boolean
  declare unitPreference: 'cm' | 'in'
  declare code?: string
  declare photoUrl?: string
  /**
   * Per-zone provenance (§8.n): zone key → estimator confidence. A zone absent
   * from this map was measured with a tape. Stored as a map rather than a key
   * list because the frontend's scan flow already distinguishes a confident
   * estimate from a shaky one, and a tailor cutting cloth should see which.
   */
  declare estimatedZones?: Record<string, 'high' | 'low'> | null
  declare createdAt: Date
  declare updatedAt: Date
  protected static override table = 'measurements'

  protected static override columns = {
    userId: 'user_id',
    isDefault: 'is_default',
    unitPreference: 'unit_preference',
    estimatedZones: 'estimated_zones',
  }

  protected override casts: CastMap = {
    values: 'json',
    estimatedZones: 'json',
    isDefault: 'boolean',
  }

  /** The user's default profile, else their oldest one. */
  static async defaultFor(userId: string): Promise<Measurement | null> {
    return (
      (await Measurement.query().where({ userId, isDefault: true }).first()) ??
      (await Measurement.query().where({ userId }).orderBy({ createdAt: 'asc' }).first())
    )
  }
}
