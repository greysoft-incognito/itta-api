import { CreatorProfile } from './../../app/models/CreatorProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class CreatorProfileFactory extends ModelFactory<CreatorProfile> {
    protected model = CreatorProfile

    protected definition () {
        return {
            location: [faker.location.state(), faker.location.country()].join(', '),
            rating: 0,
            reviewCount: 0,
            completedJobs: 0,
            avgTurnaroundDays: 0,
            reliabilityScore: 100,
            followerCount: 0,
            startingPrice: faker.number.int({ min: 100, max: 5000 }),
            verified: faker.datatype.boolean(),
            specialisms: JSON.stringify(['Ankara', 'Bridal']) as never,
            bio: faker.person.bio(),
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
