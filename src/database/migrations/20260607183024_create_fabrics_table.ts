import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateFabricsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('fabrics', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('fabrics')
            table.string('name')
            table.string('tag').unique()
            table.string('category').nullable()
            table.string('unit').nullable()
            table.string('swatch').nullable()
            table.string('imageUrl').nullable().map('image_url')
            table.json('images').nullable()
            table.integer('pricePerUnit').nullable().map('price_per_unit')
            table.string('sellerLocation').nullable().map('seller_location')
            table.float('rating').nullable()
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('soldCount').default(0).map('sold_count')
            table.json('colorVariants').nullable().map('color_variants')
            table.json('tags').nullable()
            table.text('description').nullable()
            table.timestamps()

            table.index(['userId'])
            table.index(['category'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('fabrics')
    }
}
