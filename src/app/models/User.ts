import { E164PhoneNumberCast } from '@kanun-hq/plugin-phone'
import { User as BaseUser } from '@arkstack/auth'
import { PersonalAccessToken } from './PersonalAccessToken'
import { UserNotification } from './UserNotification'
import { UserTwoFactor } from './UserTwoFactor'
import { UserFactory } from 'src/database/factories/UserFactory'
import { Attribute } from 'arkormx'

export class User extends BaseUser {
    declare id: string
    declare email: string
    declare phone: string
    declare password: string
    declare firstName: string
    declare lastName: string
    declare role: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static override factoryClass = UserFactory

    protected override casts = {
        phone: E164PhoneNumberCast,
    }

    protected static override columns = {
        firstName: 'first_name',
        lastName: 'last_name',
    }

    protected override hidden = [
        'password'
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

    // @ts-expect-error -- This a virtual field and not actually stored in the database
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
