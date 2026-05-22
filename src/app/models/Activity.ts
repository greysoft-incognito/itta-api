import { CastMap, Model } from 'arkormx'

export class Activity extends Model {
    declare id: string
    declare userId: string
    declare type: string
    declare title: string
    declare description?: string
    declare icon?: string
    declare meta: Record<string, unknown> | unknown[] | null
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'activities'


    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        meta: 'json',
    }
}
