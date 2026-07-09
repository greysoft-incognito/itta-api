import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Stable notification `topic` (BACKEND_TODO §29.zz). A template-keyed string
 * (e.g. `bid.received`, `order.milestone.shipped`) the frontend groups on,
 * instead of the fragile `${kind}::${title}` derivation. Distinct from the
 * free-form rendered title; defaults to the machine `type` at emit time.
 */
export default class AddNotificationTopicMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => {
            table.string('topic').nullable()
            // Raw column name: `user_id` was mapped in an earlier migration, so
            // the property alias isn't resolvable from this alterTable.
            table.index(['user_id', 'topic'])
        })
    }

    /** Seed the topic from the existing stable `type` for historical rows. */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw('update user_notifications set topic = type where topic is null and type is not null')
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => table.dropColumn('topic'))
    }
}
