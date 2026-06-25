import { ModelFactory } from '@arkstack/database'
import { Measurement } from './../../app/models/Measurement'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class MeasurementFactory extends ModelFactory<Measurement> {
    protected model = Measurement

    protected definition (_sequence: number) {
        return {
            label: 'Current',
            isDefault: true,
            unitPreference: 'cm' as const,
            values: JSON.stringify({
                shoulder: faker.number.int({ min: 30, max: 65 }),
                bust: faker.number.int({ min: 60, max: 160 }),
                waist: faker.number.int({ min: 50, max: 160 }),
                hip: faker.number.int({ min: 70, max: 180 }),
                sleeve: faker.number.int({ min: 40, max: 90 }),
                inseam: faker.number.int({ min: 50, max: 110 }),
            }) as any,
            code: `ITT-${faker.string.alphanumeric({ length: 4, casing: 'upper' })}`,
        }
    }
}
