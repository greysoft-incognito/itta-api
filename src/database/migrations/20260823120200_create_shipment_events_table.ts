import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Append-only audit trail for a shipment. This is what the client's delivery
 * timeline renders — `delivered` must be EVENT-BACKED, never derived from an
 * adjacent signal, which is the mistake the timeline rewrite removed.
 */
export default class CreateShipmentEventsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('shipment_events', (table) => {
            table.id('id', 'uuid').primary()
            table.string('shipmentId').map('shipment_id')
            table.string('status')
            table.string('at')
            table.string('note').nullable()
            // Who caused it — a rider action, an ops override, or the system.
            table.string('byRole').nullable().map('by_role')
            table.string('byName').nullable().map('by_name')
            table.timestamps()

            table.index(['shipmentId', 'at'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('shipment_events')
    }
}
