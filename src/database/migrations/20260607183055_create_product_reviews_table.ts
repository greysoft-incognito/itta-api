import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateProductReviewsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('product_reviews', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('productReviews')
            table.string('reviewableType').map('reviewable_type')
            table.uuid('reviewableId').map('reviewable_id')
            table.integer('rating')
            table.text('body').nullable()
            table.timestamps()

            table.index(['reviewableType', 'reviewableId'])
            // One review per user per product.
            table.unique(['userId', 'reviewableType', 'reviewableId'], 'oneReviewPerUser')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('product_reviews')
    }
}
