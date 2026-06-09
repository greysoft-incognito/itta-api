import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateClientProfilesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('client_profiles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').unique().map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('clientProfile')
            table.string('location').nullable()
            table.uuid('avatarMediaId').nullable().map('avatar_media_id')
                .foreign().references('media', 'id').onDelete('setNull').as('avatar_media')
            table.string('gender').nullable()
            table.integer('followerCount').default(0).map('follower_count')
            table.string('onboardingCompletedAt').nullable().map('onboarding_completed_at')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('client_profiles')
    }
}
