import { CastMap, Model } from 'arkormx'

export class Measurement extends Model {
    protected static override table = 'measurements'

    declare userId: string
    declare label: string
    declare values: Record<string, string | number>
    declare code?: string
    declare photoUrl?: string

    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        values: 'json',
    }
}
