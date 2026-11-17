import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Where a diaspora order ships: `{ international, country }`, null for local
 * requests.
 */
export default class AddShippingToDirectSewRequestsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.json('shipping').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('shipping'))
    }
}
