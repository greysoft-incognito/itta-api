import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A dispute opened on an order by one of its participants. At most one per order
 * (enforced in the controller). Opening a dispute moves the order to the
 * `disputed` state; resolution is admin-mediated.
 */
export default class CreateDisputesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('disputes', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('jobs', 'id').onDelete('cascade').as('order')
                .inverseAlias('dispute')
            table.string('openedBy').map('opened_by')
            table.uuid('openedById').map('opened_by_id')
            table.string('category')
            table.string('status').default('open')
            table.text('resolution').nullable()
            table.integer('refundAmount').nullable().map('refund_amount')
            table.timestamps()

            table.index(['orderId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('disputes')
    }
}
