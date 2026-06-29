import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The buy-side platform commission captured on a marketplace order, charged to
 * the buyer on top of the subtotal (`commission_bps:{buyerRole}:buy`). Stored per
 * order for transparency and reconciliation; 0 unless a buy-side rate is set.
 */
export default class AddBuyerCommissionToMarketplaceOrdersMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('marketplace_orders', (table) => {
            table.integer('buyerCommission').default(0).map('buyer_commission')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('marketplace_orders', (table) => table.dropColumn('buyer_commission'))
    }
}
