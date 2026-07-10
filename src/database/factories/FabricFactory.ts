import { Fabric } from 'src/app/models/Fabric'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

export const faker = { ...fakerEN_NG, image: pictwoImage() }

export class FabricFactory extends ModelFactory<Fabric> {
    protected model = Fabric

    protected definition (_sequence: number) {
        const name = `${faker.commerce.productMaterial()} Fabric`

        return {
            name,
            // High entropy so the unique `tag` doesn't collide across many fabrics.
            tag: `FAB-${faker.string.alphanumeric(10).toUpperCase()}`,
            category: faker.helpers.arrayElement(['ankara', 'aso-oke', 'lace', 'guinea', 'silk', 'chiffon', 'denim']),
            unit: faker.helpers.arrayElement(['yard', 'piece', '5 yards']),
            swatch: 'linear-gradient(135deg,#0f766e,#14b8a6)',
            imageUrl: faker.image.fabric({ seed: name.replace(' ', '-').toLowerCase() }),
            images: JSON.stringify([faker.image.fabric({ seed: name.replace(' ', '-').toLowerCase() })]) as any,
            pricePerUnit: faker.number.int({ min: 5000, max: 30000 }),
            sellerLocation: faker.location.city(),
            soldCount: faker.number.int({ min: 0, max: 200 }),
            colorVariants: JSON.stringify([]) as any,
            tags: JSON.stringify([faker.commerce.productMaterial()]) as any,
            description: faker.commerce.productDescription(),
        }
    }
}
