import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateContentEntriesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('content_entries', (table) => {
            table.id('id', 'uuid').primary()
            table.enum('type', ['hero_slide', 'category', 'faq', 'trust_metric', 'generic'])
            table.string('slug').nullable().unique()
            table.json('data')
            table.integer('position').default(0)
            table.boolean('active').default(true)
            table.timestamps()

            table.index(['type', 'active'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('content_entries')
    }
}
