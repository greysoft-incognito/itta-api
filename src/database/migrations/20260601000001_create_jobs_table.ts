import { Migration, SchemaBuilder } from 'arkormx'

/**
 * Backing table for the `database` queue connection (`@arkstack/queue`).
 *
 * Columns: `id` (auto increment), `queue` (string, indexed), `payload` (text),
 * `attempts` (int), `reserved_at` (nullable epoch seconds), `available_at`
 * (epoch seconds), `created_at` (epoch seconds).
 *
 * Named `queue_jobs` (not `jobs`) so it doesn't collide with the domain sew-job
 * table from `20260607183038_create_jobs_table.ts` — that name collision broke
 * the migration tooling's schema diff (a phantom index on a missing `queue`
 * column). This queue backing table is currently unconfigured/unused.
 */
export default class CreateJobsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('queue_jobs', (table) => {
            table.id('id')
            table.string('queue').index()
            table.text('payload')
            table.integer('attempts')
            table.integer('reserved_at').nullable()
            table.integer('available_at')
            table.integer('created_at')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('queue_jobs')
    }
}
