import { ModelFactory } from '@arkstack/database'
import { UserNotification } from './../../app/models/UserNotification'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class UserNotificationFactory extends ModelFactory<UserNotification> {
    protected model = UserNotification

    protected definition (_sequence: number) {
        return {
            type: 'ACCOUNT_UPDATE',
            title: faker.lorem.words(3),
            description: faker.lorem.sentence(),
            meta: JSON.stringify({}) as any,
        }
    }
}
