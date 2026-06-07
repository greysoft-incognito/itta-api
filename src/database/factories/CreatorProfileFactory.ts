import { CreatorProfile } from './../../app/models/CreatorProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class CreatorProfileFactory extends ModelFactory<CreatorProfile> {
    protected model = CreatorProfile

    protected definition () {
        return {
            location: [faker.location.state(), faker.location.country()].join(', '),
            rating: faker.number.float({ max: 5.0, min: 0.5 }),
            reviewCount: faker.number.int({ min: 10, max: 100 }),
            completedJobs: faker.number.int({ min: 3, max: 50 }),
            avgTurnaroundDays: faker.number.int({ min: 2, max: 30 }),
            reliabilityScore: faker.number.int({ min: 10, max: 100 }),
            followerCount: faker.number.int({ min: 10, max: 1000 }),
            startingPrice: faker.number.int({ min: 100, max: 5000 }),
            verified: faker.datatype.boolean(),
            specialisms: JSON.stringify(['Ankara', 'Bridal']) as any,
            bio: faker.person.bio(),
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
