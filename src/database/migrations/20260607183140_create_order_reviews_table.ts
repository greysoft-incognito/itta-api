import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A client's review of a completed order, with an optional tailor reply. One
 * review per order (enforced in the controller). Distinct from product reviews,
 * which are polymorphic over catalog items.
 */
export default class CreateOrderReviewsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('order_reviews', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('orderId').map('order_id')
                .foreign().references('jobs', 'id').onDelete('cascade').as('order')
                .inverseAlias('review')
            // Polymorphic provider being reviewed. Defaults to TailorProfile.
            table.string('providerType').default('TailorProfile').map('provider_type')
            table.uuid('providerId').map('provider_id')

            table.string('clientName').nullable().map('client_name')
            table.string('clientInitials').nullable().map('client_initials')
            table.integer('rating')
            table.text('body')
            table.string('garmentTag').nullable().map('garment_tag')
            table.text('providerReply').nullable().map('provider_reply')
            table.timestamps()

            table.index(['providerType', 'providerId'])
            table.index(['orderId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('order_reviews')
    }
}
