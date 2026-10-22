import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Promoted listing slots. A provider spends one of their plan's monthly slots
 * (`promoted_slots` quota) to lift a listing to the top of discovery for a fixed
 * window. Polymorphic so other listing kinds can be promoted later; designs today.
 */
export default class CreatePromotionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('promotions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
            table.string('promotableType').map('promotable_type')
            table.uuid('promotableId').map('promotable_id')
            table.timestamp('startsAt').map('starts_at')
            table.timestamp('endsAt').map('ends_at')
            table.timestamps('camel', 'snake')

            table.index(['userId'])
            table.index(['promotableType', 'promotableId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('promotions')
    }
}
