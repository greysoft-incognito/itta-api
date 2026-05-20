import { CastMap, Model } from 'arkormx'
import { Job } from './Job'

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

    protected override casts: CastMap = {
        specialties: 'json',
    }

    jobs () {
        return this.hasMany(Job, 'fashioneerId')
    }
}
