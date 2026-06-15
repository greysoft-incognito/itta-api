import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Per-user region and privacy preferences (one row per user). Notification
 * preferences live separately in `notification_preferences`.
 */
export default class CreateUserPreferencesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('user_preferences', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id').unique()
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('country').default('Nigeria')
            table.string('currency').default('NGN')
            table.string('language').default('English')
            table.string('profileVisibility').default('public').map('profile_visibility')
            table.boolean('showMeasurements').default(false).map('show_measurements')
            table.boolean('allowMessages').default(true).map('allow_messages')
            table.timestamps('camel', 'snake')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('user_preferences')
    }
}
