import { ModelFactory } from '@arkstack/database'
import { Job } from './../../app/models/Job'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class JobFactory extends ModelFactory<Job> {
    protected model = Job

    protected definition (_sequence: number) {
        return {
            title: faker.commerce.productName(),
            status: 'pending',
            progress: 0,
            durationDays: faker.number.int({ min: 7, max: 30 }),
            progressUpdates: JSON.stringify([]) as any,
        }
    }
}
