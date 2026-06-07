import { Model } from 'arkormx'

export class Bid extends Model {
    declare id: string
    declare requestId: string
    declare creatorId: string
    declare creatorName: string
    declare amount: number
    declare durationDays: number
    declare message?: string
    declare viewedByClient?: boolean
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'bids'

}
