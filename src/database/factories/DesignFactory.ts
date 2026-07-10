import { Design } from './../../app/models/Design'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

export const faker = { ...fakerEN_NG, image: pictwoImage() }

export class DesignFactory extends ModelFactory<Design> {
    protected model = Design

    protected definition (_sequence: number) {
        const title = faker.commerce.productName()

        return {
            title,
            price: faker.number.int({ min: 10000, max: 150000 }),
            swatch: 'linear-gradient(135deg,#1f2937,#4b5563)',
            imageUrl: faker.image.africanFashion({ seed: title.replace(' ', '-').toLowerCase() }),
            imageRatio: faker.number.float({ min: 0.6, max: 1 }),
            soldCount: faker.number.int({ min: 0, max: 300 }),
            isPremium: faker.datatype.boolean(),
            audience: faker.helpers.arrayElement(['men', 'women', 'kids', 'unisex']),
            location: faker.location.city(),
            category: faker.helpers.arrayElement(['Traditional', 'Casual', 'Formal', 'Bridal']),
            sizes: JSON.stringify(['S', 'M', 'L']) as any,
            variants: JSON.stringify([]) as any,
            // High entropy so the unique `tag` doesn't collide across many designs.
            tag: `DES-${faker.string.alphanumeric(10).toUpperCase()}`,
            description: faker.commerce.productDescription(),
            images: JSON.stringify([faker.image.africanFashion({ seed: title.replace(' ', '-').toLowerCase() })]) as any,
        }
    }
}
