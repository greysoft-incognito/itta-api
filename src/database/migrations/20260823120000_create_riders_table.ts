import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Riders — Itta's own delivery couriers for local legs. Admin-provisioned only
 * (riders never self-register), so the row is created alongside a `users` row
 * rather than through registration. `online` gates offer matching and
 * `activeShipmentId` enforces the v1 "one live run per rider" rule.
 */
export default class CreateRidersTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('riders', (table) => {
            table.id('id', 'uuid').primary()
            table.string('userId').map('user_id').unique()
            table.string('vehicle').default('bike')
            table.string('plateNumber').nullable().map('plate_number')
            table.string('city')
            table.boolean('online').default(false)
            table.string('activeShipmentId').nullable().map('active_shipment_id')
            table.boolean('active').default(true)
            table.integer('completedRuns').default(0).map('completed_runs')
            table.integer('failedRuns').default(0).map('failed_runs')
            table.float('rating').default(0)
            table.timestamps()

            // Offer matching reads online riders in a city; the ops board lists by city.
            table.index(['city', 'online'])
            table.index(['active'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('riders')
    }
}
