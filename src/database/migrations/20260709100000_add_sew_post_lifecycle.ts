import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Sew-post lifecycle (BACKEND_TODO §8.i, §29.zzz). Adds two columns the
 * frontend needs to render the owner action menu without cross-referencing bids:
 *
 *  - `closed_at` — set when a post is closed (manually or on bid acceptance).
 *    Present ⇒ not open; the FE's Active/Completed tab split reads it directly.
 *  - `accepted_bid_id` — denormalised from the accepted bid, so "awarded" is a
 *    single field lookup (awarded = accepted_bid_id IS NOT NULL) instead of a
 *    join to `bids`.
 */
export default class AddSewPostLifecycleMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('sew_requests', (table) => {
            table.timestamp('closedAt').nullable().map('closed_at')
            table.uuid('acceptedBidId').nullable().map('accepted_bid_id')
        })
    }

    /** Backfill lifecycle state from existing posts and their accepted bids. */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        // Every already-closed post gets a closed_at (best-effort: its last update).
        // timestamps() creates camelCase columns, hence the quoted identifiers.
        await DB.raw(
            'update sew_requests set closed_at = coalesce("updatedAt", "createdAt") ' +
            'where status = \'closed\' and closed_at is null',
        )
        // Link posts that already have an accepted bid.
        await DB.raw(
            'update sew_requests sr set accepted_bid_id = b.id ' +
            'from bids b where b.post_id = sr.id and b.status = \'accepted\' and sr.accepted_bid_id is null',
        )
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('sew_requests', (table) => {
            table.dropColumn('closedAt')
            table.dropColumn('acceptedBidId')
        })
    }
}
