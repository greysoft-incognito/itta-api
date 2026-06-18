import { Accessory } from 'src/app/models/Accessory'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

export const faker = { ...fakerEN_NG, image: pictwoImage() }

export class AccessoryFactory extends ModelFactory<Accessory> {
    protected model = Accessory

    protected definition (_sequence: number) {
        const name = faker.commerce.productName()

        return {
            name,
            category: faker.helpers.arrayElement(['Cap', 'Bag', 'Beads', 'Shoes', 'Wrap']),
            price: faker.number.int({ min: 5000, max: 80000 }),
            swatch: 'linear-gradient(135deg,#7c3aed,#db2777)',
            imageUrl: faker.image.fashion({ seed: name.replace(' ', '-').toLowerCase() }),
            images: JSON.stringify([faker.image.fashion({ seed: name.replace(' ', '-').toLowerCase() })]) as any,
            variants: JSON.stringify([]) as any,
            sellerLocation: faker.location.city(),
            soldCount: faker.number.int({ min: 0, max: 150 }),
        }
    }
}
