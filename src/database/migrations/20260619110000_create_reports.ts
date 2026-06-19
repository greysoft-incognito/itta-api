import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Content reports: a user flags a target (creator/client profile, sew post, or
 * review) for moderation. Owner is the reporter; an admin triages via `status`
 * and an optional `resolution`. The target is a loose polymorphic reference
 * (`targetType` + `targetId`) — reports survive their target's deletion.
 */
export default class CreateReportsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('reports', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('reporterId').map('reporter_id')
                .foreign().references('users', 'id').onDelete('cascade').as('reporter')
            table.string('targetType').map('target_type')
            table.string('targetId').map('target_id')
            table.string('reason')
            table.text('details').nullable()
            table.string('status').default('pending')
            table.text('resolution').nullable()
            table.timestamps('camel', 'snake')

            table.index(['reporterId'])
            table.index(['targetType', 'targetId'])
            table.index(['status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('reports')
    }
}
