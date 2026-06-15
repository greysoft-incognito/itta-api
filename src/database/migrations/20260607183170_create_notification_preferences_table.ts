import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Per-user notification preferences: a map of category → channel → enabled.
 */
export default class CreateNotificationPreferencesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('notification_preferences', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id').unique()
                .foreign().references('users', 'id').onDelete('cascade')
            table.json('preferences')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('notification_preferences')
    }
}
