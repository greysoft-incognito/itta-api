import { IttaDemoSeeder } from 'src/database/seeders/IttaDemoSeeder'
import { User } from 'src/app/models/User'
import { app } from 'src/core/bootstrap'

/**
 * Seed the demo population ONCE, before any test worker starts, so the seeder runs
 * in isolation (no concurrent test deletes the creators it's building content for —
 * which otherwise caused FK violations) and the seeded data is reliably present for
 * the suites that read it. Idempotent: skipped when the fixed demo account exists.
 */
export async function setup (): Promise<void> {
    void app
    const alreadySeeded = await User.query().where({ email: 'creator@itta.demo.ng' }).first()
    if (!alreadySeeded) await new IttaDemoSeeder().run()
}
