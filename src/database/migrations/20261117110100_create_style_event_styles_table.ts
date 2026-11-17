import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The discounted styles of a Style Day event, one banner slide each, in
 * display order.
 */
export default class CreateStyleEventStylesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('style_event_styles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('styleEventId').map('style_event_id')
                .foreign().references('style_events', 'id').onDelete('cascade').as('event')
                .inverseAlias('styles')
            table.uuid('designId').nullable().map('design_id')
                .foreign().references('designs', 'id').onDelete('setNull').as('design')
                .inverseAlias('styleEventStyles')
            table.string('fashionId').nullable().map('fashion_id')
            table.string('title')
            table.string('imageUrl').map('image_url')
            table.integer('originalPrice').map('original_price')
            table.integer('eventPrice').map('event_price')
            table.integer('position').default(0)
            table.timestamps('camel', 'snake')

            table.index(['styleEventId', 'position'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('style_event_styles')
    }
}
