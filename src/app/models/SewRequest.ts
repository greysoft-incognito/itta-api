import { CastMap, Model } from 'arkormx'
import { SewRequestFactory } from 'src/database/factories/SewRequestFactory'
import { MoneyCast } from './Casts/MoneyCast'

export class SewRequest extends Model {
    protected static factoryClass = SewRequestFactory
    declare id: string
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
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'sew_requests'


    protected static override columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        images: 'json',
        attachedDesignIds: 'json',
        budgetMin: MoneyCast,
        budgetMax: MoneyCast,
    }
}
