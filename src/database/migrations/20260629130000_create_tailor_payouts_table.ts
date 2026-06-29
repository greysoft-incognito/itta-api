import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A tailor's withdrawal of their available earnings balance. Initiated by the
 * tailor, sent to Paystack as a Transfer, and finalised by the transfer webhook.
 * `amount` is whole naira (MoneyCast converts on the provider boundary). Mirrors
 * `seller_payouts` (Phase 14D); `tailorId` is the owning user's id.
 */
export default class CreateTailorPayoutsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('tailor_payouts', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('tailorId').map('tailor_id')
                .foreign().references('users', 'id').onDelete('cascade').as('tailor')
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

            table.index(['tailorId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('tailor_payouts')
    }
}
