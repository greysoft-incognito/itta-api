import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateDesignsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('designs', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('designs')
            table.string('title')
            table.integer('price')
            table.string('imageUrl').nullable().map('image_url')
            table.string('imageRatio').nullable().map('image_ratio')
            table.float('rating').nullable()
            table.integer('sewedCount').nullable().map('sewed_count')
            table.string('audience').nullable()
            table.string('location').nullable()
            table.string('category').nullable()
            table.json('sizes').nullable()
            table.string('tag').nullable().unique()
            table.text('description').nullable()
            table.json('images').nullable()
            table.boolean('isBookmarked').nullable().map('is_bookmarked')
            table.string('designerName').nullable().map('designer_name')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('designs')
    }
}
