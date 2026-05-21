import { Migration, SchemaBuilder } from '@arkstack/database'

export default class AddUserOwnershipToIttaDomainTablesMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        for (const tableName of ['designs', 'fabrics', 'sew_requests', 'measurements', 'activities']) {
            schema.alterTable(tableName, () => {
                // table.uuid('userId').map('user_id')
                //     .foreign().references('users', 'id').onDelete('cascade').as('user')
                //     .inverseAlias(tableName)
            })
        }
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        for (const tableName of ['designs', 'fabrics', 'sew_requests', 'measurements', 'activities']) {
            schema.alterTable(tableName, () => {
                // table.dropColumn('user_id')
            })
        }
    }
}
