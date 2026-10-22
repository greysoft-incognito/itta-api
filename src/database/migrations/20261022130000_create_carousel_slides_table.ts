import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The home hero carousel. Each slide is its own custom-designed image with
 * optional copy, linking to a collection, a URL / app path, or nothing.
 * Admins order (`position`), switch (`active`) and schedule (`startsAt`/`endsAt`)
 * slides; the public list only returns the ones live now.
 */
export default class CreateCarouselSlidesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('carousel_slides', (table) => {
            table.id('id', 'uuid').primary()
            table.string('title').nullable()
            table.text('subtitle').nullable()
            table.string('tagLabel').nullable().map('tag_label')
            table.string('tagTone').nullable().map('tag_tone')
            table.string('imageUrl').map('image_url')
            table.string('linkType').default('none').map('link_type')
            table.string('linkTarget').nullable().map('link_target')
            table.integer('position').default(0)
            table.boolean('active').default(true)
            table.timestamp('startsAt').nullable().map('starts_at')
            table.timestamp('endsAt').nullable().map('ends_at')
            table.timestamps('camel', 'snake')

            table.index(['active', 'position'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('carousel_slides')
    }
}
