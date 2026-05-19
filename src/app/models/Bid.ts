import { Model } from 'arkormx'

export class Bid extends Model {
    protected static override table = 'bids'

    declare requestId: string
    declare fashioneerId: string
    declare fashioneerName: string
    declare amount: number
    declare durationDays: number
    declare message?: string
    declare viewedBySewee?: boolean
}
