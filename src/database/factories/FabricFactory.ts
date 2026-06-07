import { ModelFactory } from '@arkstack/database'
import { Fabric } from './../../app/models/Fabric'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class FabricFactory extends ModelFactory<Fabric> {
    protected model = Fabric

    protected definition (_sequence: number) {
        return {
            name: `${faker.commerce.productMaterial()} Fabric`,
            tag: `FAB-${faker.string.numeric(6)}`,
            imageUrl: faker.image.urlPicsumPhotos(),
            pricePerUnit: faker.number.int({ min: 5000, max: 30000 }),
            tags: JSON.stringify([faker.commerce.productMaterial()]) as any,
            description: faker.commerce.productDescription(),
            isBookmarked: false,
        }
    }
}
