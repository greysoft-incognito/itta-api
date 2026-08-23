import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The renter's delivery charge for a booking (§8.z). One round-trip quote
 * covering both the `rental-out` and `rental-return` runs.
 *
 * It is deliberately NOT part of `deposit`: a deposit is refundable and this
 * never is.
 */
export default class AddRentalDeliveryFeeMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('rentals', (table) => {
            table.integer('deliveryFee').nullable().map('delivery_fee')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('rentals', (table) => {
            table.dropColumn('delivery_fee')
        })
    }
}
