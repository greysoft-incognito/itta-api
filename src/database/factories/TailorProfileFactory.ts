import { TailorProfile } from './../../app/models/TailorProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class TailorProfileFactory extends ModelFactory<TailorProfile> {
    protected model = TailorProfile

    protected definition () {
        return {
            location: [faker.location.state(), faker.location.country()].join(', '),
            // Realistic aggregates so cards/profiles read as established studios.
            rating: faker.number.float({ min: 3.6, max: 5, fractionDigits: 1 }),
            reviewCount: faker.number.int({ min: 5, max: 140 }),
            completedJobs: faker.number.int({ min: 3, max: 220 }),
            avgTurnaroundDays: faker.number.int({ min: 5, max: 21 }),
            reliabilityScore: faker.number.int({ min: 72, max: 100 }),
            followerCount: faker.number.int({ min: 8, max: 600 }),
            startingPrice: faker.number.int({ min: 100, max: 5000 }),
            verified: faker.datatype.boolean(),
            specialisms: JSON.stringify(['Ankara', 'Bridal']) as never,
            bio: faker.person.bio(),
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
