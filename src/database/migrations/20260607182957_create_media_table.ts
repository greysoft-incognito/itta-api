import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateMediaTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('media', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('ownerId').map('owner_id')
                .foreign().references('users', 'id').onDelete('cascade').as('owner')
                .inverseAlias('media')
            table.string('disk')
            table.string('objectKey').unique().map('object_key')
            table.string('url')
            table.string('mimeType').map('mime_type')
            table.integer('byteSize').map('byte_size')
            table.string('checksum')
            table.string('purpose')
            table.string('status')
            table.json('variants').nullable()
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('media')
    }
}
