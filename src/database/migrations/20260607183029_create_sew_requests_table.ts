import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Public sew posts: a client's open call for bids (distinct from a direct,
 * creator-targeted request). Obsolete per-fabric/colour/occasion columns from
 * the earlier generic request shape are dropped in favour of the app's SewPost
 * contract — body, tags, a budget spec, tagged styles, and bid gates.
 */
export default class CreateSewRequestsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('sew_requests', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('sewPosts')

            table.text('body')
            table.json('tags').nullable()
            table.string('budgetKind').default('open').map('budget_kind')
            table.integer('budgetAmount').nullable().map('budget_amount')
            table.integer('desiredDeliveryDays').nullable().map('desired_delivery_days')
            table.string('location').nullable()
            table.json('images').nullable()
            // Fashion IDs of public designs/fabrics the client tagged.
            table.json('taggedStyleIds').nullable().map('tagged_style_ids')
            // Optional client-set eligibility gates for who may bid.
            table.json('bidGates').nullable().map('bid_gates')
            table.string('status').default('open')
            table.timestamps()

            table.index(['userId', 'status'])
            table.index(['status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('sew_requests')
    }
}
