import { Migration, SchemaBuilder } from 'arkormx'

export default class CreateUsersTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('users', (table) => {
            table.id('id', 'uuid').primary()
            table.string('firstName').nullable().map('first_name')
            table.string('lastName').nullable().map('last_name')
            table.string('email').unique().index()
            table.string('phone').unique().index().nullable()
            table.string('password')
            table.enum('role', ['client', 'tailor', 'seller', 'curator', 'admin', 'creator']).enumName('UserRole')
            table.string('emailVerificationCode').nullable().map('email_verification_code')
            table.string('emailVerifiedAt').nullable().map('email_verified_at')
            table.string('phoneVerificationCode').nullable().map('phone_verification_code')
            table.string('phoneVerifiedAt').nullable().map('phone_verified_at')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('users')
    }
}
