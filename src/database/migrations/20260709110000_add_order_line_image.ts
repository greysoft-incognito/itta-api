import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Snapshot the product image onto each order line (BACKEND_TODO §29.y). Captured
 * at purchase time from the listing's listable, so order detail renders a real
 * thumbnail per line without an N+1 lookup and survives the listing being
 * delisted or re-imaged.
 */
export default class AddOrderLineImageMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('order_lines', (table) => {
            table.string('imageUrl').nullable().map('image_url')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('order_lines', (table) => table.dropColumn('imageUrl'))
    }
}
