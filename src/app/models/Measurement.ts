import { CastMap, Model } from 'arkormx'

export class Measurement extends Model {
    declare id: string
    declare userId: string
    declare label: string
    declare values: Record<string, unknown> | unknown[]
    declare code?: string
    declare photoUrl?: string
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'measurements'


    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        values: 'json',
    }
}
