import { ModelFactory } from '@arkstack/database'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

export const faker = { ...fakerEN_NG, image: pictwoImage() }

export class ReadyMadeProductFactory extends ModelFactory<ReadyMadeProduct> {
    protected model = ReadyMadeProduct

    protected definition (_sequence: number) {
        const name = faker.commerce.productName()

        return {
            name,
            category: faker.helpers.arrayElement(['Agbada', 'Kaftan', 'Gown', 'Shirt', 'Two-Piece']),
            price: faker.number.int({ min: 15000, max: 200000 }),
            sizes: JSON.stringify(['S', 'M', 'L', 'XL']) as any,
            swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
            imageUrl: faker.image.urlPicsumPhotos({ seed: name.replace(' ', '-').toLowerCase() }),
            images: JSON.stringify([faker.image.fashion({ seed: name.replace(' ', '-').toLowerCase() })]) as any,
            variants: JSON.stringify([]) as any,
            sellerLocation: faker.location.city(),
            soldCount: faker.number.int({ min: 0, max: 250 }),
        }
    }
}
