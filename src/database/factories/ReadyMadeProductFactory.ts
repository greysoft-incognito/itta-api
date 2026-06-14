import { ModelFactory } from '@arkstack/database'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class ReadyMadeProductFactory extends ModelFactory<ReadyMadeProduct> {
    protected model = ReadyMadeProduct

    protected definition (_sequence: number) {
        return {
            name: faker.commerce.productName(),
            category: faker.helpers.arrayElement(['Agbada', 'Kaftan', 'Gown', 'Shirt', 'Two-Piece']),
            price: faker.number.int({ min: 15000, max: 200000 }),
            sizes: JSON.stringify(['S', 'M', 'L', 'XL']) as any,
            swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
            imageUrl: faker.image.urlPicsumPhotos(),
            images: JSON.stringify([faker.image.urlPicsumPhotos()]) as any,
            variants: JSON.stringify([]) as any,
            sellerLocation: faker.location.city(),
            rating: faker.number.float({ min: 3, max: 5 }),
            reviewCount: faker.number.int({ min: 0, max: 90 }),
            soldCount: faker.number.int({ min: 0, max: 250 }),
        }
    }
}
