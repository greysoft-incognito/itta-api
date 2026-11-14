import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Sign-in identities from Google, Apple and Facebook. One row links a provider's
 * stable subject id to a user, so later sign-ins resolve without relying on the
 * email, which Apple only shares once.
 */
export default class CreateSocialAccountsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('social_accounts', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.string('provider')
            table.string('providerUserId').map('provider_user_id')
            table.string('email').nullable()
            table.timestamps('camel', 'snake')

            table.unique(['provider', 'providerUserId'], 'oneAccountPerProviderSubject')
            table.unique(['userId', 'provider'], 'oneProviderAccountPerUser')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('social_accounts')
    }
}
