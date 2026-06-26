import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Tailor portfolio pieces: media (swatch/image), caption, garment tag, and an
 * explicit display order.
 */
export default class CreatePortfolioItemsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('portfolio_items', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('providerId').map('provider_id')
                .foreign().references('tailor_profiles', 'id').onDelete('cascade')
                .as('tailorProfile').inverseAlias('portfolioItems')
            table.string('swatch').nullable()
            table.string('imageUrl').nullable().map('image_url')
            table.text('caption').nullable()
            table.string('garmentTag').nullable().map('garment_tag')
            table.integer('position').default(0)
            table.timestamps('camel', 'snake')

            table.index(['providerId', 'position'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('portfolio_items')
    }
}
