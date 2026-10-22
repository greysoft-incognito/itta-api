import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Media without an owner: files the platform itself ships (seeded carousel
 * banners) rather than ones a user uploaded.
 */
export default class AllowSystemOwnedMediaMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('media', (table) => {
            table.uuid('ownerId').nullable().map('owner_id').change()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('media', (table) => {
            table.uuid('ownerId').map('owner_id').change()
        })
    }
}
