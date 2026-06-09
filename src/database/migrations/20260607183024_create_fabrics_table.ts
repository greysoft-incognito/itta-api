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
            table.string('imageUrl').nullable().map('image_url')
            table.integer('pricePerUnit').nullable().map('price_per_unit')
            table.json('tags').nullable()
            table.text('description').nullable()
            table.boolean('isBookmarked').nullable().map('is_bookmarked')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('fabrics')
    }
}
