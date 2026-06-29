import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The processing fee (whole naira) withheld from a tailor payout under the
 * current payout policy. 0 unless an admin sets a non-zero withdrawal fee; stored
 * per payout so the net transferred is transparent.
 */
export default class AddProcessingFeeToTailorPayoutsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_payouts', (table) => {
            table.integer('processingFee').default(0).map('processing_fee')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_payouts', (table) => table.dropColumn('processing_fee'))
    }
}
