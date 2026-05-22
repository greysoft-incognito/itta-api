import { Migration, SchemaBuilder } from 'arkormx'

export default class CreateLikeablesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('likes', (table) => {
            table.uuid('id').primary()
            table.uuid('userId').map('user_id').foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('likeableType').map('likeable_type')
            table.uuid('likeableId').map('likeable_id')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('likes')
    }
}
