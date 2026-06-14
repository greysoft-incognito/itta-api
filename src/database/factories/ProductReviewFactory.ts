import { ModelFactory } from '@arkstack/database'
import { ProductReview } from 'src/app/models/ProductReview'
import { fakerEN_NG as faker } from '@faker-js/faker'

export class ProductReviewFactory extends ModelFactory<ProductReview> {
    protected model = ProductReview

    protected definition (_sequence: number) {
        return {
            rating: faker.number.int({ min: 3, max: 5 }),
            body: faker.lorem.sentence(),
        }
    }
}
