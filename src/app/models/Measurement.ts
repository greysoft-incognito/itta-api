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
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'measurements'


    protected static override columns = {
        userId: 'user_id',
        isDefault: 'is_default',
        unitPreference: 'unit_preference',
    }

    protected override casts: CastMap = {
        values: 'json',
        isDefault: 'boolean',
    }
}
