import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Phase 14D: a seller's withdrawal of their available balance. Initiated by the
 * seller, sent to Paystack as a Transfer, and finalised by the transfer webhook.
 * `amount` is whole naira (MoneyCast converts on the provider boundary).
 */
export default class CreateSellerPayoutsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('seller_payouts', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('sellerId').map('seller_id')
                .foreign().references('users', 'id').onDelete('cascade').as('seller')
            table.integer('amount')
            table.string('currency').default('NGN')
            table.string('status').default('pending')
            table.string('bankSummary').nullable().map('bank_summary')
            table.string('providerRecipientCode').nullable().map('provider_recipient_code')
            table.string('providerTransferCode').nullable().map('provider_transfer_code')
            table.string('providerReference').nullable().map('provider_reference')
            table.text('failureReason').nullable().map('failure_reason')
            table.json('providerData').nullable().map('provider_data')
            table.string('paidAt').nullable().map('paid_at')
            table.timestamps()

            table.index(['sellerId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('seller_payouts')
    }
}
