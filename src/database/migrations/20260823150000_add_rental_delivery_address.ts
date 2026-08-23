import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Where a rental is delivered to (§8.z). `rentals.delivery_fee` already carries
 * the round-trip charge; without an address there is nowhere to carry it to.
 *
 * The address is snapshotted at booking for the same reason a sew order snapshots
 * its own: people move, and both runs must use what the renter agreed to.
 */
export default class AddRentalDeliveryAddressMigration extends Migration {
  public async up(schema: SchemaBuilder): Promise<void> {
    schema.alterTable('rentals', (table) => {
      table.string('deliveryAddressId').nullable().map('delivery_address_id')
      table.json('deliveryAddress').nullable().map('delivery_address')
    })
  }

  public async down(schema: SchemaBuilder): Promise<void> {
    schema.alterTable('rentals', (table) => {
      table.dropColumn('delivery_address_id')
      table.dropColumn('delivery_address')
    })
  }
}
