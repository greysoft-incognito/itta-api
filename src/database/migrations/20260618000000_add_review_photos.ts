import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Order reviews may carry photos of the finished garment (data-URL/URL strings,
 * same as the rest of the app's image handling). Optional, defaults to none.
 */
export default class AddReviewPhotosMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('order_reviews', (table) => {
            table.json('photos').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('order_reviews', (table) => table.dropColumn('photos'))
    }
}
