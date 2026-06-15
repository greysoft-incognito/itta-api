import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Normalized milestones for an order. Each order owns the full ordered set of
 * stages; a milestone is "reached" once `reached_at` is stamped.
 */
export default class CreateOrderMilestonesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('order_milestones', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('jobs', 'id').onDelete('cascade').as('order')
                .inverseAlias('milestones')
            table.string('stage')
            table.string('label')
            table.integer('position').default(0)
            table.string('reachedAt').nullable().map('reached_at')
            table.text('note').nullable()
            table.json('photos').nullable()
            table.timestamps()

            table.index(['orderId', 'position'])
            table.unique(['orderId', 'stage'], 'oneMilestonePerStage')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('order_milestones')
    }
}
