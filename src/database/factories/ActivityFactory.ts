import { ModelFactory } from '@arkstack/database'
import { Activity } from './../../app/models/Activity'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class ActivityFactory extends ModelFactory<Activity> {
    protected model = Activity

    protected definition (_sequence: number) {
        return {
            type: 'ACCOUNT_ACTIVITY',
            title: faker.lorem.words(3),
            description: faker.lorem.sentence(),
            icon: 'info',
            meta: JSON.stringify({}) as any,
        }
    }
}
