import { Migration, SchemaBuilder } from '@arkstack/database'

/** The marketplace fabric a client picked for a direct sew request. */
export default class AddFabricToDirectSewRequestsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.json('fabric').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('fabric'))
    }
}
