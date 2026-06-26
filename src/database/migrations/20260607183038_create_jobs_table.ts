import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateJobsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('jobs', (table) => {
            table.id('id', 'uuid').primary()
            table.string('title')
            table.string('status')
            // Commercial terms snapshotted from the accepted bid at acceptance.
            table.integer('price').nullable()
            table.uuid('postId').nullable().map('post_id')
            // Order scheduling + lifecycle.
            table.string('currentStage').nullable().map('current_stage')
            table.string('promisedDate').nullable().map('promised_date')
            table.string('originalPromisedDate').nullable().map('original_promised_date')
            table.string('deliveredDate').nullable().map('delivered_date')
            table.integer('etaDays').nullable().map('eta_days')
            table.string('startDate').nullable().map('start_date')
            table.string('dueDate').nullable().map('due_date')
            table.string('hardStopDate').nullable().map('hard_stop_date')
            table.integer('progress').nullable()
            table.string('clientName').nullable().map('client_name')
            table.string('providerName').nullable().map('provider_name')
            table.uuid('selectedBidId').nullable().map('selected_bid_id')
                .foreign().references('bids', 'id').onDelete('cascade')
                .as('selected_bid').inverseAlias('jobs')
            table.uuid('clientId').nullable().map('client_id')
                .foreign().references('client_profiles', 'id').onDelete('cascade')
                .as('client_profile').inverseAlias('jobs')
            // Polymorphic provider (the profile fulfilling the order). Defaults to
            // TailorProfile; seller/curator profiles can fulfil once those land.
            table.string('providerType').nullable().default('TailorProfile').map('provider_type')
            table.uuid('providerId').nullable().map('provider_id')
            table.index(['providerType', 'providerId'])
            table.integer('durationDays').nullable().map('duration_days')
            table.string('endDate').nullable().map('end_date')
            table.json('progressUpdates').nullable().map('progress_updates')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('jobs')
    }
}
