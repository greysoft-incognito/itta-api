import { CastMap, Model } from 'arkormx'
import { JobFactory } from 'src/database/factories/JobFactory'
import { MoneyCast } from './Casts/MoneyCast'

export class Job extends Model {
    protected static factoryClass = JobFactory
    declare id: string
    declare title: string
    declare status: string
    declare price?: number
    declare postId?: string
    declare startDate?: string
    declare dueDate?: string
    declare hardStopDate?: string
    declare progress?: number
    declare clientName?: string
    declare creatorName?: string
    declare selectedBidId?: string
    declare clientId?: string
    declare creatorId?: string
    declare durationDays?: number
    declare endDate?: string
    declare progressUpdates?: Record<string, unknown>[]
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'jobs'


    protected override casts: CastMap = {
        progressUpdates: 'json',
        price: MoneyCast,
    }
}
