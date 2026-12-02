import { Attribute, CastMap, Model, QueryBuilder } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { User } from './User'
import { ClientProfileFactory } from 'src/database/factories/ClientProfileFactory'
import { Followable } from '@app/traits/Followable'
import { PublicProfile, profileMatch } from '@app/traits/PublicProfile'
import { KycProfile } from './KycProfile'
import { Media } from './Media'
import { BelongsToRelation } from 'arkormx/relationship'

// arkstack `use(Trait, Model)` doesn't fully reconstruct Model's static side, so TS
// flags the merged static type here. Runtime is correct; the model behaves as a
// full Model. Remove this once `use()` preserves the static side upstream.
// @ts-expect-error -- use() mixin static-side typing limitation
export class ClientProfile extends use(Followable, PublicProfile, Model) {
  declare id: string
  declare userId: string
  declare location: string | null
  declare avatarMediaId: string | null
  declare gender: string | null
  declare followerCount: number
  declare onboardingCompletedAt: Date | null
  declare createdAt: Date
  declare updatedAt: Date
  protected static table = 'client_profiles'

  protected static factoryClass = ClientProfileFactory

  protected override appends = ['name']

  protected override casts: CastMap = {
    onboardingCompletedAt: 'date',
  }

  protected static boot() {
    callTraitMethods(ClientProfile, 'boot')

    this.creating(async (profile: ClientProfile) => {
      // A user may own both a client and a tailor profile; the active `role`
      // decides which is acting. The only invariant is that the user exists.
      const user =
        (profile.getAttribute('user') as User | null) ?? (await User.query().find(profile.userId))

      if (!user) throw new Error('A client profile must belong to a user')
    })
  }

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  /** Profiles whose owner's name matches the term. */
  scopeMatching(query: QueryBuilder<ClientProfile>, term: string): void {
    query.whereRaw(...profileMatch(term))
  }

  avatarMedia(): BelongsToRelation<this, Media> {
    return this.belongsTo(Media, 'avatarMediaId', 'id')
  }

  kyc() {
    return this.morphOne(KycProfile, 'owner', 'ownerId', 'ownerType')
  }

  async name(): Promise<Attribute<string, string>> {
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
