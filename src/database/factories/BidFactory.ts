import { ModelFactory } from '@arkstack/database'
import { Bid } from './../../app/models/Bid'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class BidFactory extends ModelFactory<Bid> {
    protected model = Bid

    protected definition (_sequence: number) {
        return {
            providerName: faker.person.fullName(),
            amount: faker.number.int({ min: 25000, max: 150000 }),
            durationDays: faker.number.int({ min: 7, max: 30 }),
            message: faker.lorem.sentence(),
            viewedByClient: false,
        }
    }
}
