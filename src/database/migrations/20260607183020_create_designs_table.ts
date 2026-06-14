import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateDesignsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('designs', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('designs')
            table.uuid('catalogId').nullable().map('catalog_id')
                .foreign().references('catalogs', 'id').onDelete('setNull').as('catalog')
                .inverseAlias('designs')
            table.string('title')
            table.integer('price')
            table.string('swatch').nullable()
            table.string('imageUrl').nullable().map('image_url')
            table.string('imageRatio').nullable().map('image_ratio')
            table.float('rating').nullable()
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('soldCount').default(0).map('sold_count')
            table.boolean('isPremium').default(false).map('is_premium')
            table.string('audience').nullable()
            table.string('location').nullable()
            table.string('category').nullable()
            table.json('sizes').nullable()
            table.json('variants').nullable()
            table.string('tag').nullable().unique()
            table.text('description').nullable()
            table.json('images').nullable()
            table.string('designerName').nullable().map('designer_name')
            table.timestamps()

            table.index(['userId'])
            table.index(['catalogId'])
            table.index(['audience'])
            table.index(['category'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('designs')
    }
}
