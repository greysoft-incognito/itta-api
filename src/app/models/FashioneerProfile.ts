import { Model } from 'arkormx'

export class FashioneerProfile extends Model {
    protected static override table = 'fashioneer_profiles'

    declare userId?: string
    declare name: string
    declare location: string
    declare email?: string
    declare avatarUrl?: string
    declare rating?: number
    declare specialties?: string[]
    declare serviceInfo?: string
    declare verified?: boolean
}
