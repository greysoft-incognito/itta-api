import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Message photos now flow through the shared owned-media service (a `Message`
 * media attachment in the `photos` collection), like dispute messages and order
 * milestones. The legacy `photo_urls` column held client-supplied URLs directly
 * and is no longer written or read — drop it.
 */
export default class DropMessagePhotoUrlsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('messages', (table) => table.dropColumn('photoUrls'))
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('messages', (table) => {
            table.json('photoUrls').nullable().map('photo_urls')
        })
    }
}
