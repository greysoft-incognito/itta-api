import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Optional coordinates for rider routing (§8.z). Nigerian addresses are
 * frequently descriptive rather than geocodable, so these are a bonus that
 * upgrades a quote from `zone` to `geo` banding — NEVER a requirement. A run
 * must always be quotable and workable from the text address + phone alone.
 */
export default class AddAddressCoordinatesMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('addresses', (table) => {
            table.float('lat').nullable()
            table.float('lng').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('addresses', (table) => {
            table.dropColumn('lat')
            table.dropColumn('lng')
        })
    }
}
