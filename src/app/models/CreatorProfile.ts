import { Attribute, CastMap, Model } from 'arkormx'
import { Job } from './Job'
import { User } from './User'
import { CreatorProfileFactory } from 'src/database/factories/CreatorProfileFactory'
import { Media } from './Media'
import { MoneyCast } from './Casts/MoneyCast'

export class CreatorProfile extends Model {
    declare id: string
    declare userId: string
    declare location: string | null
    declare avatarMediaId: string | null
    declare specialisms: string[]
    declare bio: string | null
    declare startingPrice: number | null
    declare rating: number
    declare reviewCount: number
    declare completedJobs: number
    declare avgTurnaroundDays: number
    declare reliabilityScore: number
    declare followerCount: number
    declare verified: boolean
    declare onboardingCompletedAt: Date | null
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'creator_profiles'
    protected static factoryClass = CreatorProfileFactory


    protected override casts: CastMap = {
        specialisms: 'json',
        startingPrice: MoneyCast,
    }

    protected override appends = [
        'name'
    ]

    jobs () {
        return this.hasMany(Job, 'creatorId')
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    avatarMedia () {
        return this.belongsTo(Media, 'avatarMediaId', 'id')
    }

    async name () {
        await this.loadMissing('user')
        const user = this.getAttribute('user') as User

        return Attribute.make({
            get: () => user.getAttribute('name'),
            set: (value: string) => {
                const [firstName, ...lastName] = value.split(' ')
                user.setAttribute('firstName', firstName)
                user.setAttribute('lastName', lastName.join(' '))
            }
        })
    }
}
