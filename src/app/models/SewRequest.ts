import { CastMap, Model } from 'arkormx'

export class SewRequest extends Model {
    protected static override table = 'sew_requests'

    declare userId: string
    declare title: string
    declare notes?: string
    declare images?: string[]
    declare attachedDesignIds?: string[]
    declare attachedFabricId?: string
    declare attachedFabricTag?: string
    declare attachedFabricImage?: string
    declare fabricIntent?: string
    declare fabric?: string
    declare color?: string
    declare occasion?: string
    declare budgetMin?: number
    declare budgetMax?: number
    declare status: string
    declare location?: string

    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        images: 'json',
        attachedDesignIds: 'json',
    }
}
