import { SellerProfile } from './../../app/models/SellerProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class SellerProfileFactory extends ModelFactory<SellerProfile> {
    protected model = SellerProfile

    protected definition () {
        return {
            businessName: faker.company.name(),
            location: [faker.location.state(), faker.location.country()].join(', '),
            rating: 0,
            reviewCount: 0,
            fulfilledCount: 0,
            avgFulfilmentDays: 0,
            reliabilityScore: 100,
            followerCount: 0,
            verified: faker.datatype.boolean(),
            categories: JSON.stringify(['Ready-made', 'Fabrics']) as never,
            bio: faker.company.catchPhrase(),
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
