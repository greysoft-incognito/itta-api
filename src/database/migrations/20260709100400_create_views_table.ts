import { Migration, SchemaBuilder } from 'arkormx'

/**
 * Polymorphic view events. One row per view of a Viewable model (Design,
 * Catalog, …); `view_count` is derived from these at query time by the Viewable
 * trait, never stored as a column. `user_id` is nullable so anonymous views
 * still count. Mirrors the `likes` table shape.
 */
export default class CreateViewsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('views', (table) => {
            table.uuid('id').primary()
            table.uuid('userId').nullable().map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('viewableType').map('viewable_type')
            table.uuid('viewableId').map('viewable_id')
            table.timestamps()

            table.index(['viewableType', 'viewableId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('views')
    }
}
