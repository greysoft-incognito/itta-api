import { Hash } from '@arkstack/common'
import { ModelFactory } from '@arkstack/database'
import { User } from './../../app/models/User'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class UserFactory extends ModelFactory<User> {
    protected model = User

    protected async definition (_sequence: number) {
        const firstName = faker.person.firstName()
        const lastName = faker.person.lastName()

        return {
            firstName,
            lastName,
            // A high-entropy token keeps the email unique across a large seeded
            // population — plain `faker.internet.email()` collides often enough at
            // scale to abort the seed transaction (which every account shares).
            email: `${faker.internet.username({ firstName, lastName })}.${faker.string.alphanumeric(12)}@example.test`.toLowerCase(),
            phone: faker.phone.number({ style: 'international' }),
            role: faker.helpers.arrayElement(['client', 'tailor']),
            password: await Hash.make('password'),
        }
    }
}
