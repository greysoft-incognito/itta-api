import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Rental catalog items — pieces a seller lists for rent (gowns, suits,
 * traditional wear, jewellery, shoes, bags, accessories). `pricePerDay` and
 * `deposit` are whole naira (MoneyCast). Seller identity is denormalised
 * (`sellerName`/`sellerLocation`) so cards render without a join.
 */
export default class CreateRentalItemsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('rental_items', (table) => {
            table.id('id', 'uuid').primary()
            table.string('fashionId').map('fashion_id')
            table.string('sellerId').map('seller_id')
            table.string('sellerName').map('seller_name')
            table.string('sellerLocation').nullable().map('seller_location')
            table.string('name')
            table.text('description')
            table.string('category')
            table.string('swatch').default('linear-gradient(135deg, #f4f1ea, #ebe6da)')
            table.text('imageUrl').nullable().map('image_url')
            table.json('images').nullable()
            table.integer('pricePerDay').map('price_per_day')
            table.integer('deposit')
            table.integer('minDays').default(1).map('min_days')
            table.integer('maxDays').default(7).map('max_days')
            table.float('rating').nullable()
            table.integer('reviewCount').default(0).map('review_count')
            table.boolean('published').default(true)
            table.timestamps()

            table.index(['sellerId'])
            table.index(['category', 'published'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('rental_items')
    }
}
