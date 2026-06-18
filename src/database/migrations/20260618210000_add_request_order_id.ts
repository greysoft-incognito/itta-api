import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The order created when a direct sew request is accepted, so the request can
 * link to its job/order management page.
 */
export default class AddRequestOrderIdMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.uuid('orderId').nullable().map('order_id')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('orderId'))
    }
}
