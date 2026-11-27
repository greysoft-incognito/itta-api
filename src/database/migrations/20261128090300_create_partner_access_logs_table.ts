import { Migration, SchemaBuilder } from '@arkstack/database'

/** Every partner read of a user's sizing or measurements, for the user and for admins. */
export default class CreatePartnerAccessLogsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('partner_access_logs', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('grantId').map('grant_id')
                .foreign().references('measurement_grants', 'id').onDelete('cascade').as('grant')
            table.uuid('partnerClientId').map('partner_client_id')
            table.uuid('userId').map('user_id')
            table.string('action')
            table.timestamps()

            table.index(['partnerClientId', 'createdAt'])
            table.index(['userId', 'createdAt'])
            table.index(['createdAt'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('partner_access_logs')
    }
}
