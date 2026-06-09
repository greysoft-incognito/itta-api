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
import { use } from '@arkstack/common/utils'
import { HasFashionId } from '../traits/HasFashionId'
import { HasOneRelation } from 'arkormx/relationship'
import { Design } from './Design'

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

    protected static factoryClass = UserFactory

    protected casts = {
        phone: E164PhoneNumberCast,
    }

    protected static columns = {
        firstName: 'first_name',
        lastName: 'last_name',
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

    designs () {
        return this.hasMany(Design, 'userId')
    }

    entitlements () {
        return this.hasMany(Entitlement, 'userId')
    }

    async loadProfile (this: User) {
        await this.load({
            profile: (query) => {
                query.with(['user.fashionId', 'user.entitlements', 'avatarMedia'])

                if (this.role === 'creator') {
                    query.with({
                        jobs: (q: QueryBuilder<CreatorProfile, any>) => q.where({ status: 'completed' }),
                    } as never)
                }
            },
        })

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
