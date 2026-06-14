import { Fabric } from 'src/app/models/Fabric'
import { ModelFactory } from '@arkstack/database'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class FabricFactory extends ModelFactory<Fabric> {
    protected model = Fabric

    protected definition (_sequence: number) {
        return {
            name: `${faker.commerce.productMaterial()} Fabric`,
            tag: `FAB-${faker.string.numeric(6)}`,
            category: faker.helpers.arrayElement(['ankara', 'aso-oke', 'lace', 'guinea', 'silk', 'chiffon', 'denim']),
            unit: faker.helpers.arrayElement(['yard', 'piece', '5 yards']),
            swatch: 'linear-gradient(135deg,#0f766e,#14b8a6)',
            imageUrl: faker.image.urlPicsumPhotos(),
            images: JSON.stringify([faker.image.urlPicsumPhotos()]) as any,
            pricePerUnit: faker.number.int({ min: 5000, max: 30000 }),
            sellerLocation: faker.location.city(),
            rating: faker.number.float({ min: 3, max: 5 }),
            reviewCount: faker.number.int({ min: 0, max: 80 }),
            soldCount: faker.number.int({ min: 0, max: 200 }),
            colorVariants: JSON.stringify([]) as any,
            tags: JSON.stringify([faker.commerce.productMaterial()]) as any,
            description: faker.commerce.productDescription(),
        }
    }
}
