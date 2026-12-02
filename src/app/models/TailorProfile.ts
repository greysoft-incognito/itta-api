import { Attribute, CastMap, Model, QueryBuilder } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { Job } from './Job'
import { User } from './User'
import { TailorProfileFactory } from 'src/database/factories/TailorProfileFactory'
import { Followable } from '@app/traits/Followable'
import { PublicProfile, profileMatch } from '@app/traits/PublicProfile'
import { KycProfile } from './KycProfile'
import { Media } from './Media'
import { MoneyCast } from './Casts/MoneyCast'
import { BelongsToRelation } from 'arkormx/relationship'

// arkstack `use(Trait, Model)` doesn't fully reconstruct Model's static side, so TS
// flags the merged static type here. Runtime is correct; the model behaves as a
// full Model. Remove this once `use()` preserves the static side upstream.
// @ts-expect-error -- use() mixin static-side typing limitation
export class TailorProfile extends use(Followable, PublicProfile, Model) {
  declare id: string
  declare userId: string
  declare username: string | null
  declare location: string | null
  declare avatarMediaId: string | null
  declare specialisms: string[]
  declare tailorType: string | null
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
  declare bankCode: string | null
  declare accountNumber: string | null
  declare accountName: string | null
  declare paystackRecipientCode: string | null
  declare createdAt: Date
  declare updatedAt: Date
  protected static table = 'tailor_profiles'
  protected static factoryClass = TailorProfileFactory

  protected override casts: CastMap = {
    specialisms: 'json',
    startingPrice: MoneyCast,
    onboardingCompletedAt: 'date',
  }

  protected override appends = ['name']

  protected static boot() {
    callTraitMethods(TailorProfile, 'boot')

    this.creating(async (profile: TailorProfile) => {
      // A user may own both a client and a tailor profile; the active `role`
      // (not the profile's existence) decides which one is acting. So the only
      // invariant is that the owning user exists.
      const user =
        (profile.getAttribute('user') as User | null) ?? (await User.query().find(profile.userId))

      if (!user) throw new Error('A tailor profile must belong to a user')

      // Assign a unique public handle if one wasn't provided.
      if (!profile.getAttribute('username')) {
        const name = String(user.getAttribute('name') ?? '')

        profile.setAttribute('username', await TailorProfile.generateUsername(name))
      }
    })
  }

  /** Slug a display name into a handle base (lowercase alphanumeric). */
  private static slugifyHandle(name: string): string {
    return (
      (name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 24) || 'tailor'
    )
  }

  /** A unique handle derived from a name, suffixing a number on collision. */
  static async generateUsername(name: string): Promise<string> {
    const base = this.slugifyHandle(name)
    let candidate = base
    let n = 2

    while (await TailorProfile.query().where({ username: candidate }).first()) {
      candidate = `${base}${n++}`
    }

    return candidate
  }

  jobs() {
    return this.morphMany(Job, 'provider', 'providerId', 'providerType')
  }

  kyc() {
    return this.morphOne(KycProfile, 'owner', 'ownerId', 'ownerType')
  }

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  /** Profiles whose owner's name or handle matches the term. */
  scopeMatching(query: QueryBuilder<TailorProfile>, term: string): void {
    query.whereRaw(...profileMatch(term, ['username']))
  }

  avatarMedia(): BelongsToRelation<this, Media> {
    return this.belongsTo(Media, 'avatarMediaId', 'id')
  }

  async name() {
    await this.loadMissing('user')
    const user = this.getAttribute('user') as User

    return Attribute.make({
      get: () => user.getAttribute('name'),
      set: (value: string) => {
        const [firstName, ...lastName] = value.split(' ')

        user.setAttribute('firstName', firstName)
        user.setAttribute('lastName', lastName.join(' '))
      },
    })
  }
}
