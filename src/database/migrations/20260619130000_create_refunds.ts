import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Refunds against a settled marketplace payment. A refund is initiated by an
 * admin, sent to Paystack, and finalised (`processed`/`failed`) by the refund
 * webhook. The money-movement status lives here; the order flips to `refunded`
 * when a refund is initiated.
 */
export default class CreateRefundsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('refunds', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('marketplace_orders', 'id').onDelete('cascade').as('order')
            table.uuid('paymentTransactionId').map('payment_transaction_id')
                .foreign().references('payment_transactions', 'id').onDelete('cascade')
            table.uuid('initiatedById').map('initiated_by_id').nullable()
                .foreign().references('users', 'id').onDelete('setNull')
            table.integer('amount')
            table.string('currency').default('NGN')
            table.text('reason').nullable()
            table.string('status').default('pending')
            table.string('providerReference').map('provider_reference').nullable()
            table.json('providerData').map('provider_data').nullable()
            table.timestamps('camel', 'snake')

            table.index(['orderId'])
            table.index(['status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('refunds')
    }
}
