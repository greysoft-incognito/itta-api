import { ModelFactory } from '@arkstack/database'
import { Measurement } from './../../app/models/Measurement'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class MeasurementFactory extends ModelFactory<Measurement> {
    protected model = Measurement

    protected definition (_sequence: number) {
        return {
            label: 'Default Set',
            values: JSON.stringify({
                chest: faker.number.int({ min: 28, max: 52 }),
                waist: faker.number.int({ min: 24, max: 48 }),
                hips: faker.number.int({ min: 30, max: 56 }),
            }) as any,
            code: `ITT-${faker.string.alphanumeric({ length: 4, casing: 'upper' })}`,
        }
    }
}
