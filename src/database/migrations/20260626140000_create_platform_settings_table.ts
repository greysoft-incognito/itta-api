import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A tiny key→value store for operator-tunable platform settings (e.g. the
 * marketplace platform-fee bps), editable from the admin dashboard without a
 * deploy. Values are stored as strings and coerced by the reader.
 */
export default class CreatePlatformSettingsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('platform_settings', (table) => {
            table.id('id', 'uuid').primary()
            table.string('key').unique()
            table.text('value')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('platform_settings')
    }
}
