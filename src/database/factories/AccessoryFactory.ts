import { Accessory } from 'src/app/models/Accessory'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class AccessoryFactory extends ModelFactory<Accessory> {
    protected model = Accessory

    protected definition (_sequence: number) {
        return {
            name: faker.commerce.productName(),
            category: faker.helpers.arrayElement(['Cap', 'Bag', 'Beads', 'Shoes', 'Wrap']),
            price: faker.number.int({ min: 5000, max: 80000 }),
            swatch: 'linear-gradient(135deg,#7c3aed,#db2777)',
            imageUrl: faker.image.urlPicsumPhotos(),
            images: JSON.stringify([faker.image.urlPicsumPhotos()]) as any,
            variants: JSON.stringify([]) as any,
            sellerLocation: faker.location.city(),
            rating: faker.number.float({ min: 3, max: 5 }),
            reviewCount: faker.number.int({ min: 0, max: 60 }),
            soldCount: faker.number.int({ min: 0, max: 150 }),
        }
    }
}
