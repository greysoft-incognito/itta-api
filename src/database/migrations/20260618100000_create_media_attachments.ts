import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Polymorphic media attachments.
 *
 * Links a `media` row to any owning resource (`attachable_type` = the model class
 * name, `attachable_id` = its id) within a named `collection` (e.g. 'photos').
 * `ON DELETE CASCADE` means deleting a media row drops its attachments, so a
 * consuming resource never holds a dangling reference; deleting a resource drops
 * its attachments, leaving the media orphaned (refcount 0) for the sweep to GC.
 *
 * Replaces the `order_reviews.photos` json column — review photos now attach here.
 */
export default class CreateMediaAttachmentsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('media_attachments', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('mediaId').map('media_id')
                .foreign().references('media', 'id').onDelete('cascade')
            table.string('attachableType').map('attachable_type')
            table.uuid('attachableId').map('attachable_id')
            table.string('collection').default('default')
            table.integer('position').default(0)
            table.timestamps()

            table.index(['attachableType', 'attachableId', 'collection'])
            table.index(['mediaId'])
            table.unique(['mediaId', 'attachableType', 'attachableId', 'collection'])
        })

        schema.alterTable('order_reviews', (table) => table.dropColumn('photos'))
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('order_reviews', (table) => table.json('photos').nullable())
        schema.dropTable('media_attachments')
    }
}
