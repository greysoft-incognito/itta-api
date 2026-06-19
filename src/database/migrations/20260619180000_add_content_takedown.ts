import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Content takedown. A moderator can hide reported content; `taken_down_at` null =
 * visible. Public reads filter it out; restoring clears it.
 */
export default class AddContentTakedownMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('sew_requests', (table) => {
            table.timestamp('takenDownAt').nullable().map('taken_down_at')
        })
        schema.alterTable('order_reviews', (table) => {
            table.timestamp('takenDownAt').nullable().map('taken_down_at')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('sew_requests', (table) => table.dropColumn('takenDownAt'))
        schema.alterTable('order_reviews', (table) => table.dropColumn('takenDownAt'))
    }
}
