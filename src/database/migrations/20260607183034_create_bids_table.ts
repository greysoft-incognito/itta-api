import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Bids on public sew posts. Tailor identity (name, rating, Pro state, avatar,
 * portfolio swatches) is snapshotted at bid time so the bid stays evidential
 * even if the tailor's profile later changes.
 */
export default class CreateBidsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('bids', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('postId').map('post_id')
                .foreign().references('sew_requests', 'id').onDelete('cascade').as('post')
                .inverseAlias('bids')
            table.uuid('providerId').map('provider_id')
                .foreign().references('tailor_profiles', 'id').onDelete('cascade')
                .as('tailor_profile').inverseAlias('bids')

            table.string('providerName').map('provider_name')
            table.float('providerRating').default(0).map('provider_rating')
            table.boolean('providerProSubscriber').default(false).map('provider_pro_subscriber')
            table.string('providerAvatarSwatch').nullable().map('provider_avatar_swatch')
            table.json('portfolioSampleSwatches').nullable().map('portfolio_sample_swatches')

            table.integer('amount')
            table.integer('estimatedDays').map('estimated_days')
            table.text('message').nullable()
            table.boolean('viewedByClient').default(false).map('viewed_by_client')
            table.string('status').default('pending')
            table.timestamps()

            table.index(['postId', 'status'])
            table.index(['providerId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('bids')
    }
}
