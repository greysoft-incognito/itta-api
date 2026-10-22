import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Carousel images become Media records. The bucket is private, so a stored URL
 * never loads; slides now reference their image (`imageMediaId`) and the API
 * signs a fresh URL on every read.
 *
 * Slides saved with only a URL can't show anything, so they're removed (on a
 * fresh install they're the seeded launch slides, which `CarouselSeeder`
 * recreates properly once the carousel is empty).
 */
export default class ReplaceCarouselImageUrlMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('carousel_slides', (table) => {
            table.dropColumn('image_url')
            table.uuid('imageMediaId').nullable().map('image_media_id')
        })
    }

    /** Runs after the column change: drop the slides that have no image. */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw('delete from carousel_slides where image_media_id is null')
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('carousel_slides', (table) => {
            table.dropColumn('image_media_id')
            table.string('imageUrl').nullable().map('image_url')
        })
    }
}
