import { Attribute, CastMap, Model, QueryBuilder } from 'arkormx'
import { callTraitMethods, use } from '@arkstack/common/utils'

import { User } from './User'
import { SellerProfileFactory } from 'src/database/factories/SellerProfileFactory'
import { Followable } from '@app/traits/Followable'
import { PublicProfile, profileMatch } from '@app/traits/PublicProfile'
import { KycProfile } from './KycProfile'
import { Media } from './Media'
import { BelongsToRelation } from 'arkormx/relationship'

// arkstack `use(Trait, Model)` doesn't fully reconstruct Model's static side, so TS
// flags the merged static type here. Runtime is correct; the model behaves as a
// full Model. Remove this once `use()` preserves the static side upstream.
// @ts-expect-error -- use() mixin static-side typing limitation
export class SellerProfile extends use(Followable, PublicProfile, Model) {
  declare id: string
  declare userId: string
  declare businessName: string
  declare username: string | null
  declare location: string | null
  declare avatarMediaId: string | null
  declare bio: string | null
  declare categories: string[]
  declare rating: number
  declare reviewCount: number
  declare fulfilledCount: number
  declare avgFulfilmentDays: number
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
  protected static table = 'seller_profiles'
  protected static factoryClass = SellerProfileFactory

  protected static columns = {
    userId: 'user_id',
    businessName: 'business_name',
    avatarMediaId: 'avatar_media_id',
    reviewCount: 'review_count',
    fulfilledCount: 'fulfilled_count',
    avgFulfilmentDays: 'avg_fulfilment_days',
    reliabilityScore: 'reliability_score',
    followerCount: 'follower_count',
    onboardingCompletedAt: 'onboarding_completed_at',
    bankCode: 'bank_code',
    accountNumber: 'account_number',
    accountName: 'account_name',
    paystackRecipientCode: 'paystack_recipient_code',
  }

  protected override casts: CastMap = {
    categories: 'json',
    onboardingCompletedAt: 'date',
  }

  protected override appends = ['name']

  protected static boot() {
    callTraitMethods(SellerProfile, 'boot')

    this.creating(async (profile: SellerProfile) => {
      // A user may hold a client + tailor + seller profile; the active `role`
      // (not existence) decides which one acts. So the only invariant is that
      // the owning user exists.
      const user =
        (profile.getAttribute('user') as User | null) ?? (await User.query().find(profile.userId))

      if (!user) throw new Error('A seller profile must belong to a user')

      // Assign a unique public handle from the storefront name if absent.
      if (!profile.getAttribute('username')) {
        const seed = String(profile.getAttribute('businessName') ?? user.getAttribute('name') ?? '')

        profile.setAttribute('username', await SellerProfile.generateUsername(seed))
      }
    })
  }

  /** Slug a storefront name into a handle base (lowercase alphanumeric). */
  private static slugifyHandle(name: string): string {
    return (
      (name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 24) || 'seller'
    )
  }

  /** A unique handle derived from a name, suffixing a number on collision. */
  static async generateUsername(name: string): Promise<string> {
    const base = this.slugifyHandle(name)
    let candidate = base
    let n = 2

    while (await SellerProfile.query().where({ username: candidate }).first()) {
      candidate = `${base}${n++}`
    }

    return candidate
  }

  kyc() {
    return this.morphOne(KycProfile, 'owner', 'ownerId', 'ownerType')
  }

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  /** Profiles whose owner's name, handle or business name matches the term. */
  scopeMatching(query: QueryBuilder<SellerProfile>, term: string): void {
    query.whereRaw(...profileMatch(term, ['business_name', 'username']))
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
