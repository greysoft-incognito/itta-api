import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Curated collections (spotlights, flash sales, editorial edits, and dynamic
 * feed rails) that back the `/c/:slug` landing page. `items` is a denormalised
 * list of `{ kind, id, preview }` refs; `feed` (when set) makes the page load
 * items live from a matching endpoint instead.
 */
export default class CreateCollectionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('collections', (table) => {
            table.id('id', 'uuid').primary()
            table.string('slug').unique()
            table.string('title')
            table.string('subtitle').nullable()
            table.text('heroImageUrl').nullable().map('hero_image_url')
            table.text('heroBg').nullable().map('hero_bg')
            table.string('tagLabel').nullable().map('tag_label')
            table.string('tagTone').nullable().map('tag_tone')
            table.string('feed').nullable()
            table.json('items').nullable()
            table.json('relatedSlugs').nullable().map('related_slugs')
            table.string('expiresAt').nullable().map('expires_at')
            table.integer('position').default(0)
            table.boolean('published').default(true)
            table.timestamps()

            table.index(['published', 'position'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('collections')
    }
}
