import { ModelFactory } from '@arkstack/database'
import { Catalog } from './../../app/models/Catalog'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class CatalogFactory extends ModelFactory<Catalog> {
    protected model = Catalog

    protected definition (_sequence: number) {
        return {
            name: `${faker.commerce.department()} Collection`,
            visibility: faker.helpers.arrayElement(['public', 'premium']),
            previewSwatches: JSON.stringify([
                'linear-gradient(135deg,#1f2937,#4b5563)',
                'linear-gradient(135deg,#7c3aed,#db2777)',
            ]) as any,
        }
    }
}
