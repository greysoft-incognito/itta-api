import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Idempotency keys for domain events. A repeated emission with the same
 * (user, dedupe_key) is a no-op, so retries never duplicate a notification or
 * activity (or inflate unread counts).
 */
export default class AddDedupeKeysMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => {
            table.string('dedupeKey').nullable().map('dedupe_key')
            table.unique(['user_id', 'dedupe_key'], 'notificationDedupe')
        })
        schema.alterTable('activities', (table) => {
            table.string('dedupeKey').nullable().map('dedupe_key')
            table.unique(['user_id', 'dedupe_key'], 'activityDedupe')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => table.dropColumn('dedupeKey'))
        schema.alterTable('activities', (table) => table.dropColumn('dedupeKey'))
    }
}
