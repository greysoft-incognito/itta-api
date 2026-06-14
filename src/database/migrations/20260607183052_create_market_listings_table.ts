import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateMarketListingsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('market_listings', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('marketListings')
            table.string('kind')
            table.string('listableType').map('listable_type')
            table.uuid('listableId').map('listable_id')
            // Denormalized query index (synced from the per-kind detail on write)
            // so filtering, sorting, faceting, and pagination run in SQL.
            table.string('name')
            table.string('category').nullable()
            table.integer('price').default(0)
            table.string('sellerLocation').nullable().map('seller_location')
            table.float('rating').nullable()
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('soldCount').default(0).map('sold_count')
            table.timestamps()

            table.index(['userId'])
            table.index(['kind'])
            table.index(['category'])
            table.index(['price'])
            table.unique(['listableType', 'listableId'], 'marketListable')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('market_listings')
    }
}
