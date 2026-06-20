import { Seeder } from '@arkstack/database'
import { syncPlanCatalog } from 'src/app/support/features'

/**
 * Seeds the default subscription plans (Itta Plus / Itta Pro) and their feature
 * flags from the canonical blueprint. Idempotent — re-running upserts by plan code
 * and feature key, so admin edits to existing rows are preserved.
 */
export class PlanSeeder extends Seeder {
    public async run (): Promise<void> {
        await syncPlanCatalog()
    }
}
