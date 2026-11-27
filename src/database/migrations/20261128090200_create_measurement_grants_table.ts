import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A user's consent for one partner to read their sizing. The partner holds the
 * grant token (stored hashed); revoking stamps `revoked_at` and the token stops
 * answering at once.
 */
export default class CreateMeasurementGrantsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('measurement_grants', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.uuid('partnerClientId').map('partner_client_id')
                .foreign().references('partner_clients', 'id').onDelete('cascade').as('partner')
            // Null follows the user's default profile.
            table.uuid('measurementId').nullable().map('measurement_id')
                .foreign().references('measurements', 'id').onDelete('cascade').as('measurement')
            table.json('scopes')
            table.string('externalRef').nullable().map('external_ref')
            table.string('tokenHash').unique().map('token_hash')
            table.timestamp('lastUsedAt').nullable().map('last_used_at')
            table.timestamp('revokedAt').nullable().map('revoked_at')
            table.timestamps()

            table.index(['userId', 'revokedAt'])
            table.index(['partnerClientId', 'userId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('measurement_grants')
    }
}
