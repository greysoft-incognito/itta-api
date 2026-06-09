import { ClientProfile } from '@app/models/ClientProfile'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class ClientProfileFactory extends ModelFactory<ClientProfile> {
    protected model = ClientProfile

    protected definition (_sequence: number) {
        return {
            location: [faker.location.state(), faker.location.country()].join(', '),
            gender: faker.person.gender(),
            followerCount: 0,
            onboardingCompletedAt: faker.date.recent()
        }
    }
}
