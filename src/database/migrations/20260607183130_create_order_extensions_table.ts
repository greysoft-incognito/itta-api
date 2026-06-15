import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Append-only audit trail of extension requests on an order. The original
 * promised date is never mutated — only the order's live promised date shifts
 * when an extension is approved.
 */
export default class CreateOrderExtensionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('order_extensions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('jobs', 'id').onDelete('cascade').as('order')
                .inverseAlias('extensions')
            table.string('fromPromisedDate').nullable().map('from_promised_date')
            table.string('toPromisedDate').map('to_promised_date')
            table.text('reason').nullable()
            table.string('status').default('pending')
            table.string('respondedAt').nullable().map('responded_at')
            table.text('sewerNote').nullable().map('sewer_note')
            table.string('newHardStopDate').nullable().map('new_hard_stop_date')
            table.timestamps()

            table.index(['orderId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('order_extensions')
    }
}
