import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateBidsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('bids', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('requestId').map('request_id')
                .foreign().references('sew_requests', 'id').onDelete('cascade').as('sew_request')
                .inverseAlias('bids')
            table.uuid('creatorId').map('creator_id')
                .foreign().references('creator_profiles', 'id').onDelete('cascade')
                .as('creator_profile').inverseAlias('bids')
            table.string('creatorName').map('creator_name')
            table.integer('amount')
            table.integer('durationDays').map('duration_days')
            table.text('message').nullable()
            table.boolean('viewedByClient').nullable().map('viewed_by_client')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('bids')
    }
}
