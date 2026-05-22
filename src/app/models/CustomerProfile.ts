import { Model } from 'arkormx'

export class CustomerProfile extends Model {
    declare id: string
    declare userId?: string
    declare name: string
    declare location: string
    declare email?: string
    declare avatarUrl?: string
    declare rating?: number
    declare measurementCode?: string
    declare gender?: string
    declare birthday?: string
    declare countryRegion?: string
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'customer_profiles'

}
