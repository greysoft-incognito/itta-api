import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The per-charge ledger for subscriptions (one row per initial purchase or
 * renewal). Kept separate from `payment_transactions` (which is bound to a
 * marketplace order) so the order path stays untouched. The provider `reference`
 * is unique and the pending→success transition is the idempotency guard, mirroring
 * the order payment flow.
 */
export default class CreateSubscriptionPaymentsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('subscription_payments', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('subscriptionId').map('subscription_id')
                .foreign().references('subscriptions', 'id').onDelete('cascade').as('subscription')
                .inverseAlias('payments')
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.string('provider').default('paystack')
            table.string('reference').unique()
            table.string('status').default('pending')
            table.string('purpose').default('initial')
            table.integer('amount').default(0)
            table.string('currency').default('NGN')
            table.string('authorizationUrl').nullable().map('authorization_url')
            table.json('providerData').nullable().map('provider_data')
            table.timestamp('periodStart').nullable().map('period_start')
            table.timestamp('periodEnd').nullable().map('period_end')
            table.timestamps('camel', 'snake')

            table.index(['subscriptionId'])
            table.index(['status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('subscription_payments')
    }
}
