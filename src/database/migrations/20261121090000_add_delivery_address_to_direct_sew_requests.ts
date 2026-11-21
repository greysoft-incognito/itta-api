import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The client's address a direct sew request delivers the finished garment to.
 */
export default class AddDeliveryAddressToDirectSewRequestsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.uuid('deliveryAddressId').nullable().map('delivery_address_id')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('deliveryAddressId'))
    }
}
