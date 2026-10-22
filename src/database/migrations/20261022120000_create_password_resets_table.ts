import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Password reset codes. `POST /auth/forgot` stores a 6-digit code against the
 * account's email or phone; `PUT /auth/forgot/:token` checks it (5-minute
 * window) and sets the new password. The model and flow existed without this
 * table, so every reset request failed.
 */
export default class CreatePasswordResetsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('password_resets', (table) => {
            table.id('id', 'uuid').primary()
            table.string('email').nullable()
            table.string('phone').nullable()
            table.string('token')
            table.timestamps('camel', 'snake')

            table.index(['token'])
            table.index(['email'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('password_resets')
    }
}
