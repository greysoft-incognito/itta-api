import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Rental bookings — a renter's reservation of a {@link rental_items} piece for a
 * date window. Carries an `itemSnapshot` so the booking renders even if the
 * source item is delisted or repriced, the deposit/fee/total (whole naira), the
 * lifecycle `status`, and the two-sided damage-claim / dispute payloads.
 */
export default class CreateRentalsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('rentals', (table) => {
            table.id('id', 'uuid').primary()
            table.string('fashionId').map('fashion_id')
            table.string('itemId').map('item_id')
            table.string('clientId').map('client_id')
            table.string('sellerId').map('seller_id')
            table.json('itemSnapshot').map('item_snapshot')
            table.string('startDate').map('start_date')
            table.string('endDate').map('end_date')
            table.integer('rentalFee').map('rental_fee')
            table.integer('deposit')
            table.integer('total')
            table.string('currency').default('NGN')
            table.string('status').default('pending_payment')
            table.string('paymentReference').nullable().map('payment_reference')
            table.string('termsVersion').nullable().map('terms_version')
            table.string('termsAcceptedAt').nullable().map('terms_accepted_at')
            table.string('collectedAt').nullable().map('collected_at')
            table.string('returnedAt').nullable().map('returned_at')
            table.json('damageClaim').nullable().map('damage_claim')
            table.json('damageDispute').nullable().map('damage_dispute')
            table.string('disputeId').nullable().map('dispute_id')
            table.timestamps()

            table.index(['clientId', 'status'])
            table.index(['sellerId', 'status'])
            table.index(['itemId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('rentals')
    }
}
