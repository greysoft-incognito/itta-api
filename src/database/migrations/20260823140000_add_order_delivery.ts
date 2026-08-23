import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Delivery on a sew order (§8.z). A sew order had NO delivery address at all —
 * not on `sew_requests`, not on `jobs` — so nothing could be quoted or carried.
 *
 * The fee is quoted and LOCKED at bid acceptance: the client sees one figure at
 * the moment they commit, and that is the figure charged. `deliveryAddress` is a
 * snapshot of the address as agreed, because people move and the run must use
 * what both sides saw.
 */
export default class AddOrderDeliveryMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('jobs', (table) => {
            table.string('deliveryAddressId').nullable().map('delivery_address_id')
            table.json('deliveryAddress').nullable().map('delivery_address')
            // Whole naira, like every other money column.
            table.integer('deliveryFee').nullable().map('delivery_fee')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('jobs', (table) => {
            table.dropColumn('delivery_address_id')
            table.dropColumn('delivery_address')
            table.dropColumn('delivery_fee')
        })
    }
}
