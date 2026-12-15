import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Payment on a sew order. An accepted order waits in `pending_payment` until the
 * client pays its price plus delivery fee; `paidAt` marks the charge that moved
 * it to `active`, and `paymentReference` is the Paystack reference of the
 * latest checkout attempt.
 */
export default class AddPaymentToJobsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('jobs', (table) => {
            table.string('paymentReference').nullable().unique().map('payment_reference')
            table.timestamp('paidAt').nullable().map('paid_at')
        })
    }

    /**
     * Orders created before sew orders took payment count as paid at creation,
     * so work already in progress and tailor balances carry on unchanged.
     */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw(`update jobs set paid_at = "createdAt" where paid_at is null`)
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('jobs', (table) => {
            table.dropColumn('payment_reference')
            table.dropColumn('paid_at')
        })
    }
}
