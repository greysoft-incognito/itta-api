import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Shipments — one physical journey: an item, a pickup, a dropoff, one
 * accountable party. Exactly one of `orderId | rentalId | marketplaceOrderId`
 * names what is being moved.
 *
 * `provider` is the seam that keeps this open-ended: v1 carries the four local
 * legs with `itta-rider` and leaves interstate parcels `self-declared`; a
 * courier company drops in later as a third provider WITHOUT re-cutting the
 * order state machine.
 *
 * The `ITT-S-…` code comes from the polymorphic `fashion_ids` table via the
 * HasFashionId trait — NOT a denormalised column — so it stays canonical with
 * designs/fabrics/catalogs rather than drifting the way rentals did.
 *
 * Party rows are stored as JSON snapshots rather than FKs — a rider must be
 * able to work from the name/phone/directions agreed at creation even if the
 * profile or address later changes.
 */
export default class CreateShipmentsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('shipments', (table) => {
            table.id('id', 'uuid').primary()
            table.string('leg')
            table.string('provider').default('itta-rider')
            table.string('status').default('draft')

            // Exactly one of these three is set (enforced in the model/service).
            table.string('orderId').nullable().map('order_id')
            table.string('rentalId').nullable().map('rental_id')
            table.string('marketplaceOrderId').nullable().map('marketplace_order_id')

            table.string('itemSummary').map('item_summary')
            table.json('pickup')
            table.json('dropoff')
            table.json('rider').nullable()
            table.string('riderId').nullable().map('rider_id')

            // Whole naira, like every other money column (MoneyCast on the model).
            table.integer('riderFee').default(0).map('rider_fee')
            table.integer('platformFee').default(0).map('platform_fee')
            table.float('distanceKm').nullable().map('distance_km')
            table.string('city').nullable()

            table.string('requestedAt').nullable().map('requested_at')
            table.string('assignedAt').nullable().map('assigned_at')
            table.string('pickedUpAt').nullable().map('picked_up_at')
            table.string('deliveredAt').nullable().map('delivered_at')
            table.string('dueBy').nullable().map('due_by')

            table.json('proofPickup').nullable().map('proof_pickup')
            table.json('proofDropoff').nullable().map('proof_dropoff')
            table.string('failureReason').nullable().map('failure_reason')
            table.timestamps()

            // The rider offer feed: unassigned runs in a city.
            table.index(['status', 'city'])
            // The ops dispatch board and a rider's own history.
            table.index(['riderId', 'status'])
            // "Shipments for this record" lookups.
            table.index(['orderId'])
            table.index(['rentalId'])
            table.index(['marketplaceOrderId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('shipments')
    }
}
