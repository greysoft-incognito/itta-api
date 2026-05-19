import { Model } from 'arkormx'

export class Measurement extends Model {
    protected static override table = 'measurements'

    declare label: string
    declare values: Record<string, string | number>
    declare code?: string
    declare photoUrl?: string
}
