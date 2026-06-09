import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateCreatorProfilesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('creator_profiles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').unique().map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('creatorProfile')
            table.string('location').nullable()
            table.uuid('avatarMediaId').nullable().map('avatar_media_id')
                .foreign().references('media', 'id').onDelete('setNull').as('avatar_media')
            table.json('specialisms').nullable()
            table.text('bio').nullable()
            table.integer('startingPrice').nullable().map('starting_price')
            table.float('rating').default(0)
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('completedJobs').default(0).map('completed_jobs')
            table.float('avgTurnaroundDays').default(0).map('avg_turnaround_days')
            table.float('reliabilityScore').default(100).map('reliability_score')
            table.integer('followerCount').default(0).map('follower_count')
            table.boolean('verified').default(false)
            table.string('onboardingCompletedAt').nullable().map('onboarding_completed_at')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('creator_profiles')
    }
}
