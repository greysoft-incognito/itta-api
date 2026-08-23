import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The carrier behind a self-declared parcel (§8.z). `tracking_number` already
 * existed but was write-only with nothing to interpret it; naming the carrier
 * is what makes a tracking number actionable for the buyer.
 */
export default class AddMarketplaceOrderCarrierMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('marketplace_orders', (table) => {
            table.string('carrier').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('marketplace_orders', (table) => {
            table.dropColumn('carrier')
        })
    }
}
