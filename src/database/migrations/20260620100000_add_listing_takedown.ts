import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Marketplace listing takedown. An admin can unpublish (hide) any listing;
 * `taken_down_at` null = published. Public marketplace reads filter it out.
 */
export default class AddListingTakedownMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('market_listings', (table) => {
            table.timestamp('takenDownAt').nullable().map('taken_down_at')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('market_listings', (table) => table.dropColumn('takenDownAt'))
    }
}
