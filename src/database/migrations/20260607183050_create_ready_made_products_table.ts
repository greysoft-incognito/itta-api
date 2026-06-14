import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateReadyMadeProductsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('ready_made_products', (table) => {
            table.id('id', 'uuid').primary()
            table.string('name')
            table.string('category').nullable()
            table.integer('price')
            table.json('sizes').nullable()
            table.string('swatch').nullable()
            table.string('imageUrl').nullable().map('image_url')
            table.json('images').nullable()
            table.json('variants').nullable()
            table.string('sellerLocation').nullable().map('seller_location')
            table.float('rating').nullable()
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('soldCount').default(0).map('sold_count')
            table.timestamps()

            table.index(['category'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('ready_made_products')
    }
}
