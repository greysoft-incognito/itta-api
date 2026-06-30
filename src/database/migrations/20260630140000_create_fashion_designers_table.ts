import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Fashion designer registry (Phase 15 curator surface). Attribution metadata a
 * curator references when submitting a design — not an Itta auth account. Deduped
 * by case-insensitive name in the controller; `name` is unique to block exact
 * duplicates.
 */
export default class CreateFashionDesignersTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('fashion_designers', (table) => {
            table.id('id', 'uuid').primary()
            table.string('name').unique()
            table.string('origin').nullable()
            table.text('bio').nullable()
            table.uuid('createdByUserId').nullable().map('created_by_user_id')
                .foreign().references('users', 'id').onDelete('setNull').as('created_by_user')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('fashion_designers')
    }
}
