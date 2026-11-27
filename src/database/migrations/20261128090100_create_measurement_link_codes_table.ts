import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * One-time codes a user hands to a partner to link their measurements. Only the
 * hash is stored; a code works once and only until `expires_at`.
 */
export default class CreateMeasurementLinkCodesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('measurement_link_codes', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            // Null follows the user's default profile.
            table.uuid('measurementId').nullable().map('measurement_id')
                .foreign().references('measurements', 'id').onDelete('cascade').as('measurement')
            table.json('scopes')
            table.string('codeHash').unique().map('code_hash')
            table.timestamp('expiresAt').map('expires_at')
            table.timestamp('consumedAt').nullable().map('consumed_at')
            table.timestamps()

            table.index(['userId'])
            table.index(['expiresAt'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('measurement_link_codes')
    }
}
