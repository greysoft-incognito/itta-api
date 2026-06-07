import { Attribute } from 'arkormx'
import { E164PhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Model } from '@arkstack/database'
import { PersonalAccessToken } from './PersonalAccessToken'
import { UserFactory } from 'src/database/factories/UserFactory'
import { UserNotification } from './UserNotification'
import { UserTwoFactor } from './UserTwoFactor'
import type { UserRole } from 'src/app/support/roles'
import { ClientProfile } from './ClientProfile'
import { CreatorProfile } from './CreatorProfile'

export class User extends Model {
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

    protected static override columns = {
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

    clientProfile () {
        return this.hasOne(ClientProfile, 'userId')
    }

    creatorProfile () {
        return this.hasOne(CreatorProfile, 'userId')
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
