import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

import { Catalog } from './../../app/models/Catalog'
import { ModelFactory } from '@arkstack/database'

const faker = { ...fakerEN_NG, image: pictwoImage() }

export class CatalogFactory extends ModelFactory<Catalog> {
    protected model = Catalog

    protected definition (_sequence: number) {
        const name = `${faker.commerce.department()} Collection`
        const seed = name.replace(/\s+/g, '-').toLowerCase()

        return {
            name,
            visibility: faker.helpers.arrayElement(['public', 'premium']),
            // Cover previews are real fashion imagery (the fallback for a catalog
            // with no attached preview media).
            previewSwatches: JSON.stringify([
                faker.image.africanFashion({ seed: `${seed}-1` }),
                faker.image.fashion({ seed: `${seed}-2` }),
                faker.image.africanFashion({ seed: `${seed}-3` }),
            ]) as any,
        }
    }
}
