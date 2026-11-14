import { Attribute, QueryBuilder } from 'arkormx'
import { E164PhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Model } from '@arkstack/database'
import { PersonalAccessToken } from './PersonalAccessToken'
import { UserFactory } from 'src/database/factories/UserFactory'
import { UserNotification } from './UserNotification'
import { UserTwoFactor } from './UserTwoFactor'
import type { UserRole } from 'src/app/support/roles'
import { ClientProfile } from './ClientProfile'
import { TailorProfile } from './TailorProfile'
import { SellerProfile } from './SellerProfile'
import { Entitlement } from './Entitlement'
import { Media } from './Media'
import { Subscription } from './Subscription'
import { use } from '@arkstack/common/utils'
import { HasFashionId } from '../traits/HasFashionId'
import { HasOneRelation } from 'arkormx/relationship'
import { Design } from './Design'
import { Catalog } from './Catalog'
import { Activity } from './Activity'
import { DirectSewRequest } from './DirectSewRequest'
import { Role } from './Role'
import { SocialAccount } from './SocialAccount'
import { UserPermission } from './UserPermission'

export class User extends use(HasFashionId, Model) {
  declare id: string
  declare email: string
  declare phone: string
  declare password: string
  declare firstName: string
  declare lastName: string
  declare role: UserRole
  declare createdAt: Date
  declare updatedAt: Date
  declare emailVerifiedAt: Date
  declare phoneVerifiedAt: Date
  declare emailVerificationCode: string | null
  declare phoneVerificationCode: string | null
  declare suspendedAt: Date | null
  declare suspensionReason: string | null
  /** Admin-provisioned curator token; null = not a curator. Shareable for delegation. */
  declare curationCode: string | null

  protected static factoryClass = UserFactory

  protected casts = {
    phone: E164PhoneNumberCast,
  }

  protected static columns = {
    firstName: 'first_name',
    lastName: 'last_name',
    suspendedAt: 'suspended_at',
    suspensionReason: 'suspension_reason',
    curationCode: 'curation_code',
  }

  protected override hidden = [
    'password',
    // The curation code is a delegation token — surface it deliberately (the
    // curator's own /me/profiles), never in incidental user serialization.
    'curationCode',
  ]

  protected override appends = ['name', 'isCurator']

  socialAccounts() {
    return this.hasMany(SocialAccount, 'userId')
  }

  personalAccessTokens() {
    return this.hasMany(PersonalAccessToken, 'userId')
  }

  twoFactor() {
    return this.hasOne(UserTwoFactor, 'userId')
  }

  notifications() {
    return this.hasMany(UserNotification, 'userId')
  }

  /**
   * Each role maps to its own profile relation (one per `(user, role)`). Roles
   * without a dedicated profile yet — `seller` (Phase 14), `curator` (Phase 15),
   * `admin` — resolve to the client profile. Extend this map as those land.
   */
  private static readonly PROFILE_RELATIONS: Partial<
    Record<UserRole, 'clientProfile' | 'tailorProfile' | 'sellerProfile'>
  > = {
    client: 'clientProfile',
    tailor: 'tailorProfile',
    seller: 'sellerProfile',
  }

  /** Create an account together with the profile for its role. */
  static async register(attributes: Partial<User>): Promise<User> {
    return this.transaction(async () => {
      const user = await new User().fill(attributes).save()

      await user.profile().with('user').make().save()

      return user
    })
  }

  /** The profile for the user's currently active `role`. */
  profile(): HasOneRelation<this, TailorProfile | ClientProfile | SellerProfile> {
    const relation = User.PROFILE_RELATIONS[this.role] ?? 'clientProfile'

    return this[relation]() as never
  }

  clientProfile() {
    return this.hasOne(ClientProfile, 'userId')
  }

  tailorProfile() {
    return this.hasOne(TailorProfile, 'userId')
  }

  sellerProfile() {
    return this.hasOne(SellerProfile, 'userId')
  }

  media() {
    return this.hasMany(Media, 'ownerId')
  }

  /** Admin RBAC: roles assigned to this user (each bundles permissions). */
  roles() {
    return this.belongsToMany(Role, 'user_roles', 'user_id', 'role_id')
  }

  /** Admin RBAC: per-user permission overrides (grant/deny) on top of roles. */
  permissionOverrides() {
    return this.hasMany(UserPermission, 'userId')
  }

  activity() {
    return this.hasMany(Activity, 'userId')
  }

  designs() {
    return this.hasMany(Design, 'userId')
  }

  catalogs() {
    return this.hasMany(Catalog, 'userId')
  }

  entitlements() {
    return this.hasMany(Entitlement, 'userId')
  }

  subscriptions() {
    return this.hasMany(Subscription, 'userId')
  }

  /** Direct sew requests sent to this user as the tailor (their inbox). */
  receivedSewRequests() {
    return this.hasMany(DirectSewRequest, 'providerId')
  }

  async loadProfile(this: User) {
    await this.loadMissing(['fashionId', 'entitlements'])
    await this.load({
      profile: (query) => {
        query.with('avatarMedia')

        if (this.role === 'tailor') {
          query.with({
            jobs: (q: QueryBuilder<TailorProfile, any>) => q.where({ status: 'completed' }),
          } as never)
        }
      },
    })

    const profile = this.getAttribute('profile') as ClientProfile | TailorProfile | null

    if (profile) {
      const { profile: _profile, ...userAttributes } = this.getRawAttributes()
      const profileUser = User.hydrate(userAttributes)
        .setLoadedRelation('fashionId', this.getAttribute('fashionId'))
        .setLoadedRelation('entitlements', this.getAttribute('entitlements'))

      profile.setLoadedRelation('user', profileUser)
    }

    return this
  }

  name(): Attribute<string, string> {
    return Attribute.make({
      get: () => [this.firstName, this.lastName].filter(Boolean).join(' '),
      set: (value: string) => {
        const [firstName, ...lastName] = value.split(' ')

        this.setAttribute('firstName', firstName)
        this.setAttribute('lastName', lastName.join(' '))
      },
    })
  }

  /**
   * Derived: a curator is any user holding a curation code. Computed as an
   * accessor (not a global-scope select) so it never leaks into relation-filter
   * or aggregate subqueries, which can't compile a raw select.
   */
  isCurator(): Attribute<boolean, never> {
    return Attribute.make({
      get: () => this.getAttribute('curationCode') != null,
    })
  }
}
