import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Payment transactions against a marketplace order. The provider `reference` is
 * unique, and the pending→success transition is the idempotency guard so a
 * replayed webhook never fulfils an order twice.
 */
export default class CreatePaymentTransactionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('payment_transactions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('marketplace_orders', 'id').onDelete('cascade').as('order')
                .inverseAlias('payments')
            table.string('provider').default('paystack')
            table.string('reference').unique()
            table.string('status').default('pending')
            table.integer('amount').default(0)
            table.string('currency').default('NGN')
            table.string('authorizationUrl').nullable().map('authorization_url')
            table.json('providerData').nullable().map('provider_data')
            table.timestamps('camel', 'snake')

            table.index(['orderId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('payment_transactions')
    }
}
