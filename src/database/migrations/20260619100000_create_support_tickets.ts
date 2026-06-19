import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Support tickets: user-submitted help requests, suggestions, problem reports,
 * and product ratings. Owner-scoped with a tracked status; an admin can respond
 * and move the status. Ratings carry a 1–5 score; the others carry a subject.
 */
export default class CreateSupportTicketsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('support_tickets', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('kind')
            table.string('subject').nullable()
            table.string('category').nullable()
            table.text('message')
            table.integer('rating').nullable()
            table.string('status').default('open')
            table.text('response').nullable()
            table.json('meta').nullable()
            table.timestamps('camel', 'snake')

            table.index(['userId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('support_tickets')
    }
}
