import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A line on a marketplace order: a product (ready-made / fabric / accessory),
 * its variant, quantity, and snapshotted unit price + line total.
 */
export default class CreateOrderLinesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('order_lines', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('marketplace_orders', 'id').onDelete('cascade').as('order')
                .inverseAlias('lines')
            table.uuid('marketListingId').nullable().map('market_listing_id')
            table.string('listableType').map('listable_type')
            table.uuid('listableId').map('listable_id')
            table.string('name')
            table.json('variant').nullable()
            table.integer('quantity').default(1)
            table.integer('unitPrice').default(0).map('unit_price')
            table.integer('lineTotal').default(0).map('line_total')
            table.timestamps('camel', 'snake')

            table.index(['orderId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('order_lines')
    }
}
