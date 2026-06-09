import { Attribute, Model } from 'arkormx'
import { User } from './User'
import { ClientProfileFactory } from 'src/database/factories/ClientProfileFactory'
import { Media } from './Media'

export class ClientProfile extends Model {
    declare id: string
    declare userId: string
    declare location: string | null
    declare avatarMediaId: string | null
    declare gender: string | null
    declare followerCount: number
    declare onboardingCompletedAt: Date | null
    declare createdAt: Date
    declare updatedAt: Date
    protected static override table = 'client_profiles'

    protected static factoryClass = ClientProfileFactory

    protected override appends = [
        'name'
    ]

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    avatarMedia () {
        return this.belongsTo(Media, 'avatarMediaId', 'id')
    }

    async name (): Promise<Attribute<string, string>> {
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
