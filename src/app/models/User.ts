import { Attribute, QueryBuilder } from 'arkormx'
import { E164PhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Model } from '@arkstack/database'
import { PersonalAccessToken } from './PersonalAccessToken'
import { UserFactory } from 'src/database/factories/UserFactory'
import { UserNotification } from './UserNotification'
import { UserTwoFactor } from './UserTwoFactor'
import type { UserRole } from 'src/app/support/roles'
import { ClientProfile } from './ClientProfile'
import { CreatorProfile } from './CreatorProfile'
import { Entitlement } from './Entitlement'
import { Media } from './Media'
import { Subscription } from './Subscription'
import { use } from '@arkstack/common/utils'
import { HasFashionId } from '../traits/HasFashionId'
import { HasOneRelation } from 'arkormx/relationship'
import { Design } from './Design'
import { Catalog } from './Catalog'
import { Activity } from './Activity'
import { Role } from './Role'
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

    protected static factoryClass = UserFactory

    protected casts = {
        phone: E164PhoneNumberCast,
    }

    protected static columns = {
        firstName: 'first_name',
        lastName: 'last_name',
        suspendedAt: 'suspended_at',
        suspensionReason: 'suspension_reason',
    }

    protected override hidden = [
        'password'
    ]

    protected override appends = [
        'name'
    ]

    personalAccessTokens () {
        return this.hasMany(PersonalAccessToken, 'userId')
    }

    twoFactor () {
        return this.hasOne(UserTwoFactor, 'userId')
    }

    notifications () {
        return this.hasMany(UserNotification, 'userId')
    }

    profile (): HasOneRelation<this, (CreatorProfile | ClientProfile)> {
        return this.role === 'creator'
            ? this.creatorProfile() as never
            : this.clientProfile() as never
    }

    clientProfile () {
        return this.hasOne(ClientProfile, 'userId')
    }

    creatorProfile () {
        return this.hasOne(CreatorProfile, 'userId')
    }

    media () {
        return this.hasMany(Media, 'ownerId')
    }

    /** Admin RBAC: roles assigned to this user (each bundles permissions). */
    roles () {
        return this.belongsToMany(Role, 'user_roles', 'user_id', 'role_id')
    }

    /** Admin RBAC: per-user permission overrides (grant/deny) on top of roles. */
    permissionOverrides () {
        return this.hasMany(UserPermission, 'userId')
    }

    activity () {
        return this.hasMany(Activity, 'userId')
    }

    designs () {
        return this.hasMany(Design, 'userId')
    }

    catalogs () {
        return this.hasMany(Catalog, 'userId')
    }

    entitlements () {
        return this.hasMany(Entitlement, 'userId')
    }

    subscriptions () {
        return this.hasMany(Subscription, 'userId')
    }

    async loadProfile (this: User) {
        await this.loadMissing(['fashionId', 'entitlements'])
        await this.load({
            profile: (query) => {
                query.with('avatarMedia')

                if (this.role === 'creator') {
                    query.with({
                        jobs: (q: QueryBuilder<CreatorProfile, any>) => q.where({ status: 'completed' }),
                    } as never)
                }
            },
        })

        const profile = this.getAttribute('profile') as ClientProfile | CreatorProfile | null

        if (profile) {
            const { profile: _profile, ...userAttributes } = this.getRawAttributes()
            const profileUser = User.hydrate(userAttributes)
                .setLoadedRelation('fashionId', this.getAttribute('fashionId'))
                .setLoadedRelation('entitlements', this.getAttribute('entitlements'))

            profile.setLoadedRelation('user', profileUser)
        }

        return this
    }

    name (): Attribute<string, string> {
        return Attribute.make({
            get: () => [this.firstName, this.lastName].filter(Boolean).join(' '),
            set: (value: string) => {
                const [firstName, ...lastName] = value.split(' ')
                this.setAttribute('firstName', firstName)
                this.setAttribute('lastName', lastName.join(' '))
            }
        })
    }

}
