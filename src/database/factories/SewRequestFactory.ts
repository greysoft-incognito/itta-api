import { ModelFactory } from '@arkstack/database'
import { SewRequest } from './../../app/models/SewRequest'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class SewRequestFactory extends ModelFactory<SewRequest> {
    protected model = SewRequest

    protected definition (_sequence: number) {
        return {
            title: faker.commerce.productName(),
            notes: faker.lorem.sentence(),
            images: JSON.stringify([]) as any,
            attachedDesignIds: JSON.stringify([]) as any,
            fabricIntent: 'client_upload' as const,
            color: faker.color.human(),
            occasion: faker.helpers.arrayElement(['Wedding', 'Corporate', 'Casual']),
            budgetMin: faker.number.int({ min: 20000, max: 50000 }),
            budgetMax: faker.number.int({ min: 60000, max: 150000 }),
            status: 'open' as const,
            location: faker.location.city(),
        }
    }
}
