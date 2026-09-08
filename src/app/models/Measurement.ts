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
  /** Zone keys whose value came from the photo estimator, not a tape (§8.n). */
  declare estimatedZones?: string[] | null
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
}
