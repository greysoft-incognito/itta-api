import { Attribute, CastMap, Model } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { Job } from './Job'
import { User } from './User'
import { CreatorProfileFactory } from 'src/database/factories/CreatorProfileFactory'
import { Followable } from '@app/traits/Followable'
import { KycProfile } from './KycProfile'
import { Media } from './Media'
import { MoneyCast } from './Casts/MoneyCast'
import { BelongsToRelation } from 'arkormx/relationship'

// arkstack `use(Trait, Model)` doesn't fully reconstruct Model's static side, so TS
// flags the merged static type here. Runtime is correct; the model behaves as a
// full Model. Remove this once `use()` preserves the static side upstream.
// @ts-expect-error -- use() mixin static-side typing limitation
export class CreatorProfile extends use(Followable, Model) {
    declare id: string
    declare userId: string
    declare username: string | null
    declare location: string | null
    declare avatarMediaId: string | null
    declare specialisms: string[]
    declare creatorType: string | null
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
    protected static table = 'creator_profiles'
    protected static factoryClass = CreatorProfileFactory


    protected override casts: CastMap = {
        specialisms: 'json',
        startingPrice: MoneyCast,
        onboardingCompletedAt: 'date',
    }

    protected override appends = [
        'name'
    ]

    protected static boot () {
        callTraitMethods(CreatorProfile, 'boot')

        this.creating(async (profile: CreatorProfile) => {
            // A user may own both a client and a creator profile; the active `role`
            // (not the profile's existence) decides which one is acting. So the only
            // invariant is that the owning user exists.
            const user = (profile.getAttribute('user') as User | null)
                ?? await User.query().find(profile.userId)

            if (!user) throw new Error('A creator profile must belong to a user')

            // Assign a unique public handle if one wasn't provided.
            if (!profile.getAttribute('username')) {
                const name = String(user.getAttribute('name') ?? '')
                profile.setAttribute('username', await CreatorProfile.generateUsername(name))
            }
        })
    }

    /** Slug a display name into a handle base (lowercase alphanumeric). */
    private static slugifyHandle (name: string): string {
        return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'creator'
    }

    /** A unique handle derived from a name, suffixing a number on collision. */
    static async generateUsername (name: string): Promise<string> {
        const base = this.slugifyHandle(name)
        let candidate = base
        let n = 2

        while (await CreatorProfile.query().where({ username: candidate }).first()) {
            candidate = `${base}${n++}`
        }

        return candidate
    }

    jobs () {
        return this.hasMany(Job, 'creatorId')
    }

    kyc () {
        return this.morphOne(KycProfile, 'owner', 'ownerId', 'ownerType')
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    avatarMedia (): BelongsToRelation<this, Media> {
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
