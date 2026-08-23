import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Link an awarded post/bid back to the order it produced (§8.x).
 *
 * Accepting a bid creates an order, but nothing pointed at it: `Bid`, `SewPost`
 * and `Order` each lacked the others' id (`jobs.post_id` points the wrong way
 * for this, and `Order.sewRequestId` is the sew-REQUEST id, not the post's). The
 * awarded post's action sheet could therefore only push the user at `/orders`
 * and let them hunt — which is why its button read "Find order" rather than
 * "View order". One stamped id turns that into a direct link.
 */
export default class AddAwardedOrderLinksMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('bids', (table) => {
            table.string('orderId').nullable().map('order_id')
        })
        schema.alterTable('sew_requests', (table) => {
            table.string('orderId').nullable().map('order_id')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('bids', (table) => {
            table.dropColumn('order_id')
        })
        schema.alterTable('sew_requests', (table) => {
            table.dropColumn('order_id')
        })
    }
}
