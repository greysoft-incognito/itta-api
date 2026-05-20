import { CastMap, Model } from 'arkormx'

export class Activity extends Model {
    protected static override table = 'activities'

    declare userId: string
    declare type: string
    declare title: string
    declare description?: string
    declare icon?: string
    declare meta?: Record<string, string> | string

    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        meta: 'json',
    }
}
