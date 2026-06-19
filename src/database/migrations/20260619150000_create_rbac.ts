import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Admin RBAC. Admins are regular `User`s holding ≥1 admin role or permission.
 * `permissions` are atomic capabilities; `roles` bundle them (`role_permissions`);
 * users get roles (`user_roles`) and/or per-user `user_permissions` carrying an
 * explicit grant/deny effect — a per-user effect overrides whatever a role grants.
 */
export default class CreateRbacTablesMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('permissions', (table) => {
            table.id('id', 'uuid').primary()
            table.string('key').unique()
            table.string('description').nullable()
            table.timestamps('camel', 'snake')
        })

        schema.createTable('roles', (table) => {
            table.id('id', 'uuid').primary()
            table.string('key').unique()
            table.string('description').nullable()
            table.timestamps('camel', 'snake')
        })

        schema.createTable('role_permissions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('roleId').map('role_id')
                .foreign().references('roles', 'id').onDelete('cascade')
            table.uuid('permissionId').map('permission_id')
                .foreign().references('permissions', 'id').onDelete('cascade')
            table.timestamps('camel', 'snake')
            table.unique(['roleId', 'permissionId'], 'uniqueRolePermission')
        })

        schema.createTable('user_roles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('roleId').map('role_id')
                .foreign().references('roles', 'id').onDelete('cascade')
            table.timestamps('camel', 'snake')
            table.unique(['userId', 'roleId'], 'uniqueUserRole')
        })

        schema.createTable('user_permissions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('permissionId').map('permission_id')
                .foreign().references('permissions', 'id').onDelete('cascade')
            // 'grant' adds the capability; 'deny' removes it even if a role grants it.
            table.string('effect').default('grant')
            table.timestamps('camel', 'snake')
            table.unique(['userId', 'permissionId'], 'uniqueUserPermission')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('user_permissions')
        schema.dropTable('user_roles')
        schema.dropTable('role_permissions')
        schema.dropTable('roles')
        schema.dropTable('permissions')
    }
}
