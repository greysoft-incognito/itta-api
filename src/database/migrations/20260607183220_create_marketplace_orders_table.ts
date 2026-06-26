import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A marketplace purchase: one order per seller, carrying buyer, destination
 * (a shipping address, or a tailor for shipped-to-tailor fabric), commercial
 * totals, payment reference, and fulfilment status. Distinct from the sew-job
 * order ([[Job]]).
 */
export default class CreateMarketplaceOrdersTableMigration extends Migration {
    public async up(schema: SchemaBuilder): Promise<void> {
        schema.createTable('marketplace_orders', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('buyerId').map('buyer_id')
                .foreign().references('users', 'id').onDelete('cascade').as('buyer')
            table.uuid('sellerId').map('seller_id')
                .foreign().references('users', 'id').onDelete('cascade').as('seller')
            table.uuid('addressId').nullable().map('address_id')
                .foreign().references('addresses', 'id').onDelete('setNull').as('address')
            // Fabric shipped directly to a tailor, optionally linked to a request.
            table.uuid('shipToProviderId').nullable().map('ship_to_provider_id')
            table.uuid('sewRequestId').nullable().map('sew_request_id')

            table.integer('subtotal').default(0)
            table.integer('shippingFee').default(0).map('shipping_fee')
            table.integer('total').default(0)
            table.string('currency').default('NGN')

            table.string('status').default('pending_payment')
            table.string('fulfilmentStatus').default('unfulfilled').map('fulfilment_status')
            table.string('paymentReference').nullable().map('payment_reference')
            table.string('trackingNumber').nullable().map('tracking_number')
            table.string('paidAt').nullable().map('paid_at')
            table.string('shippedAt').nullable().map('shipped_at')
            table.string('deliveredAt').nullable().map('delivered_at')
            table.timestamps('camel', 'snake')

            table.index(['buyerId', 'status'])
            table.index(['sellerId', 'status'])
        })
    }

    public async down(schema: SchemaBuilder): Promise<void> {
        schema.dropTable('marketplace_orders')
    }
}
