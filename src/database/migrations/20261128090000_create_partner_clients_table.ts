import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Partners (e.g. a retailer) that read a user's sizes or measurements through
 * the partner API once the user links them. Admin-provisioned; the secret is
 * stored as a SHA-256 hash and shown once.
 */
export default class CreatePartnerClientsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('partner_clients', (table) => {
            table.id('id', 'uuid').primary()
            table.string('name')
            table.string('slug').unique()
            table.string('status').default('active')
            table.string('clientId').unique().map('client_id')
            table.string('secretHash').map('secret_hash')
            table.json('allowedScopes').map('allowed_scopes')
            table.string('contactEmail').nullable().map('contact_email')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('partner_clients')
    }
}
