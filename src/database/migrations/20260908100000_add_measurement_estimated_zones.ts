import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Per-zone provenance on a measurement profile (BACKEND_TODO §8.n).
 *
 * `values` records WHAT a zone measures but not HOW it was obtained. The
 * photo-estimate flow and a tape measure are not equally trustworthy, and §8.aa
 * releases these numbers to a tailor who is about to cut expensive cloth — so
 * the release has to be able to say which figures were estimated.
 *
 * Stored as the list of zone keys that came from the estimator rather than a
 * flag per value, because the shape of `values` is a plain `{ zone: cm }` map
 * the frontend round-trips wholesale; a parallel key list leaves that contract
 * untouched.
 */
export default class AddMeasurementEstimatedZonesMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('measurements', (table) => {
            table.json('estimatedZones').nullable().map('estimated_zones')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('measurements', (table) => table.dropColumn('estimatedZones'))
    }
}
