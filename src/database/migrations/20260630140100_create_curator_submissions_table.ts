import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Curator submissions (Phase 15 curator surface). A design a curator queues for
 * moderation — title, ordered image URLs, category, designer attribution, and an
 * audience tag. Created `pending`; an admin moderates it into the public Design
 * library (approval pipeline is a separate admin surface). Scoped to the owning
 * curator via `curator_user_id`.
 */
export default class CreateCuratorSubmissionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('curator_submissions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('curatorUserId').map('curator_user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('curator')
            table.string('title')
            table.json('images').nullable()
            table.string('category')
            table.string('subCategory').nullable().map('sub_category')
            table.uuid('designerId').nullable().map('designer_id')
                .foreign().references('fashion_designers', 'id').onDelete('setNull').as('designer')
            table.string('designerName').map('designer_name')
            table.string('targetGender').nullable().map('target_gender')
            table.text('notes').nullable()
            table.string('status').default('pending')
            table.string('reviewedAt').nullable().map('reviewed_at')
            table.text('rejectionReason').nullable().map('rejection_reason')
            table.timestamps()

            table.index(['curatorUserId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('curator_submissions')
    }
}
