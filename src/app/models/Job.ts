import { CastMap, Model } from 'arkormx'

export class Job extends Model {
    declare id: string
    declare title: string
    declare status: string
    declare startDate?: string
    declare dueDate?: string
    declare hardStopDate?: string
    declare progress?: number
    declare customerName?: string
    declare fashioneerName?: string
    declare selectedBidId?: string
    declare seweeId?: string
    declare fashioneerId?: string
    declare durationDays?: number
    declare endDate?: string
    declare progressUpdates?: Record<string, unknown>[]
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'jobs'


    protected override casts: CastMap = {
        progressUpdates: 'json',
    }
}
