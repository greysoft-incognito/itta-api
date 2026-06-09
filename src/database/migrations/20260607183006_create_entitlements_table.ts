import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateEntitlementsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('entitlements', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('entitlements')
            table.string('plan')
            table.string('audience')
            table.string('status')
            table.string('source')
            table.date('activatedAt').map('activated_at')
            table.date('expiresAt').nullable().map('expires_at')
            table.date('revokedAt').nullable().map('revoked_at')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('entitlements')
    }
}
