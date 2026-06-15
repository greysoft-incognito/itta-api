import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Messages within a dispute thread. Admin-mediated: client and creator post to
 * the thread, and an admin can post with a status change.
 */
export default class CreateDisputeMessagesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('dispute_messages', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('disputeId').map('dispute_id')
                .foreign().references('disputes', 'id').onDelete('cascade').as('dispute')
                .inverseAlias('messages')
            table.string('party')
            table.uuid('authorId').map('author_id')
            table.string('authorName').map('author_name')
            table.text('body')
            table.json('photos').nullable()
            table.string('statusChange').nullable().map('status_change')
            table.timestamps()

            table.index(['disputeId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('dispute_messages')
    }
}
