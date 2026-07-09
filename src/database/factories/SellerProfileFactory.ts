import { SellerProfile } from './../../app/models/SellerProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class SellerProfileFactory extends ModelFactory<SellerProfile> {
    protected model = SellerProfile

    protected definition () {
        return {
            businessName: faker.company.name(),
            location: [faker.location.state(), faker.location.country()].join(', '),
            // Realistic aggregates so storefront cards read as active vendors.
            rating: faker.number.float({ min: 3.6, max: 5, fractionDigits: 1 }),
            reviewCount: faker.number.int({ min: 5, max: 140 }),
            fulfilledCount: faker.number.int({ min: 3, max: 320 }),
            avgFulfilmentDays: faker.number.int({ min: 1, max: 7 }),
            reliabilityScore: faker.number.int({ min: 72, max: 100 }),
            followerCount: faker.number.int({ min: 8, max: 600 }),
            verified: faker.datatype.boolean(),
            categories: JSON.stringify(['Ready-made', 'Fabrics']) as never,
            bio: faker.company.catchPhrase(),
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
