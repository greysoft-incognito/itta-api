import { ModelFactory } from '@arkstack/database'
import { Design } from './../../app/models/Design'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class DesignFactory extends ModelFactory<Design> {
    protected model = Design

    protected definition (_sequence: number) {
        return {
            title: faker.commerce.productName(),
            price: faker.number.int({ min: 10000, max: 150000 }),
            swatch: 'linear-gradient(135deg,#1f2937,#4b5563)',
            imageUrl: faker.image.urlPicsumPhotos(),
            imageRatio: faker.number.float({ min: 0.6, max: 1 }),
            rating: faker.number.float({ min: 3, max: 5 }),
            reviewCount: faker.number.int({ min: 0, max: 120 }),
            soldCount: faker.number.int({ min: 0, max: 300 }),
            isPremium: faker.datatype.boolean(),
            audience: faker.helpers.arrayElement(['men', 'women', 'kids', 'unisex']),
            location: faker.location.city(),
            category: faker.helpers.arrayElement(['Traditional', 'Casual', 'Formal', 'Bridal']),
            sizes: JSON.stringify(['S', 'M', 'L']) as any,
            variants: JSON.stringify([]) as any,
            tag: `DES-${faker.string.numeric(6)}`,
            description: faker.commerce.productDescription(),
            images: JSON.stringify([faker.image.urlPicsumPhotos()]) as any,
        }
    }
}
