import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The Style Day style a direct sew request was ordered from, with the event
 * price it was fixed at.
 */
export default class AddStyleEventToDirectSewRequestsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.json('styleEvent').nullable().map('style_event')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('styleEvent'))
    }
}
