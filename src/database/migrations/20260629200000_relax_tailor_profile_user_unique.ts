import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Relax the one-tailor-profile-per-user rule (Phase 15B): a curator owns many
 * tailor profiles under their own `user_id`, so `user_id` can no longer be
 * UNIQUE. Per-type cardinality for non-curators is enforced in the application
 * layer (`ProfilesController`). Redefines the column without the unique
 * constraint via `.change()`.
 */
export default class RelaxTailorProfileUserUniqueMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.uuid('userId').map('user_id').change()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.uuid('userId').unique().map('user_id').change()
        })
    }
}
