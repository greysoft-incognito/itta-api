import { IttaDemoSeeder } from 'src/database/seeders/IttaDemoSeeder'
import { User } from 'src/app/models/User'
import { app } from 'src/core/bootstrap'
import { fakerEN_NG } from '@faker-js/faker'

/**
 * Seed the demo population ONCE, before any test worker starts, so the seeder runs
 * in isolation (no concurrent test deletes the tailors it's building content for —
 * which otherwise caused FK violations) and the seeded data is reliably present for
 * the suites that read it. Idempotent: skipped when the fixed demo account exists.
 *
 * The faker RNG is pinned to a fixed seed here (tests only — real `ark seed` stays
 * varied) so the population is deterministic run-to-run; without it the random
 * counts/ratings/reviews make count-sensitive suites intermittently flaky.
 */
export async function setup (): Promise<void> {
    void app
    fakerEN_NG.seed(20260101)
    const alreadySeeded = await User.query().where({ email: 'tailor@itta.demo.ng' }).first()
    if (!alreadySeeded) await new IttaDemoSeeder().run()
}
