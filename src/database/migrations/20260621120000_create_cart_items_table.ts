import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Persistent marketplace cart, one row per (user, listing, variant). The
 * `variant_key` is a stable string derived from the variant so the same product
 * in two variants is two distinct lines; it backs the uniqueness constraint
 * (empty string when the listing has no variant).
 */
export default class CreateCartItemsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('cart_items', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('marketListingId').map('market_listing_id')
                .foreign().references('market_listings', 'id').onDelete('cascade')
            table.json('variant').nullable()
            table.string('variantKey').default('').map('variant_key')
            table.integer('quantity').default(1)
            table.timestamps('camel', 'snake')

            table.unique(['userId', 'marketListingId', 'variantKey'])
            table.index(['userId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('cart_items')
    }
}
