import { Hash } from '@arkstack/common'
import { ModelFactory } from '@arkstack/database'
import { User } from '@app/models/User'
import { faker } from '@faker-js/faker'

export class UserFactory extends ModelFactory<User> {
    protected model = User

    protected definition (_sequence: number) {
        return {
            'firstName': faker.person.firstName(),
            'lastName': faker.person.lastName(),
            'email': faker.internet.email(),
            'phone': faker.phone.number({ style: 'international' }),
            'role': faker.helpers.arrayElement(['customer', 'fashioneer']),
            'password': Hash.make('password'),
        }
    }
}
