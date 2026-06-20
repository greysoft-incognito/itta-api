import { describe, expect, it } from 'vitest'

import { Catalog } from 'src/app/models/Catalog'
import { Design } from 'src/app/models/Design'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Job } from 'src/app/models/Job'
import { MarketListing } from 'src/app/models/MarketListing'
import { User } from 'src/app/models/User'
import { app } from 'src/core/bootstrap'

// The demo population is seeded once in tests/setup/global-seed.ts (before any
// worker), so this smoke test just asserts the seeder produced a valid population.
describe('IttaDemoSeeder (faker population, query-by-role)', () => {
    it('produced the fixed demo accounts and faker discovery content', async () => {
        void app

        const all = (await User.query().get()).all()
        const demoCreator = all.find(u => u.getAttribute('email') === 'creator@itta.demo.ng')
        expect(demoCreator, 'demo creator account exists').toBeTruthy()
        expect(all.some(u => u.getAttribute('email') === 'client@itta.demo.ng')).toBe(true)

        // The demo creator owns a catalog + faker designs (no picsum placeholders).
        const designs = (await Design.query().where({ userId: demoCreator!.id }).get()).all()
        expect(designs.length).toBeGreaterThan(0)
        expect(new Set(designs.map(d => d.getAttribute('title'))).size).toBeGreaterThan(0)
        expect(String(designs[0].getAttribute('imageUrl'))).not.toMatch(/picsum\.photos\/id\//)
        expect((await Catalog.query().where({ userId: demoCreator!.id }).get()).all().length).toBeGreaterThan(0)

        // Marketplace + work queries run and have seeded rows.
        expect((await MarketListing.query().get()).all().length).toBeGreaterThan(0)
        await Job.query().get()
        await DirectSewRequest.query().get()
    })
})
