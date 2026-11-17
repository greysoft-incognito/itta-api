import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Style Day events: an admin-scheduled window that opens styles at a discount.
 * Status (draft, scheduled, live, ended) is derived from `published` and the
 * schedule.
 */
export default class CreateStyleEventsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('style_events', (table) => {
            table.id('id', 'uuid').primary()
            table.string('title')
            table.string('tagline').nullable()
            table.string('template').default('indigo')
            table.timestamp('startsAt').map('starts_at')
            table.timestamp('endsAt').map('ends_at')
            table.boolean('published').default(false)
            table.timestamps('camel', 'snake')

            table.index(['published', 'startsAt', 'endsAt'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('style_events')
    }
}
