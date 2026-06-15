import { CastMap, Model } from 'arkormx'
import { ActivityFactory } from 'src/database/factories/ActivityFactory'

export class Activity extends Model {
    protected static factoryClass = ActivityFactory
    declare id: string
    declare userId: string
    declare type: string
    declare title: string
    declare description?: string
    declare icon?: string
    declare meta: Record<string, unknown> | unknown[] | null
    declare dedupeKey?: string | null
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'activities'


    protected static override columns = {
        userId: 'user_id',
        dedupeKey: 'dedupe_key',
    }

    protected override casts: CastMap = {
        meta: 'json',
    }
}
