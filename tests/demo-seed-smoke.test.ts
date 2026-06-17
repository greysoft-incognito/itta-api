import { afterAll, describe, expect, it } from 'vitest'

import { Catalog } from 'src/app/models/Catalog'
import { Design } from 'src/app/models/Design'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { IttaDemoSeeder } from 'src/database/seeders/IttaDemoSeeder'
import { Job } from 'src/app/models/Job'
import { MarketListing } from 'src/app/models/MarketListing'
import { User } from 'src/app/models/User'
import { app } from 'src/core/bootstrap'

describe('IttaDemoSeeder (faker population, query-by-role)', () => {
    const seededUserIds: string[] = []

    afterAll(async () => {
        // Cascade-delete the population this run created (FK onDelete cascade
        // removes their profiles/designs/catalogs/posts/bids/orders/etc.).
        for (const id of seededUserIds) await User.query().where({ id }).delete()
    })

    it('runs end-to-end and produces a valid, faker-generated population', async () => {
        void app
        const before = new Set((await User.query().get()).all().map(u => u.id))

        await new IttaDemoSeeder().run()

        const seeded = (await User.query().get()).all().filter(u => !before.has(u.id))
        seededUserIds.push(...seeded.map(u => u.id))

        // Fixed demo-login accounts exist.
        const all = (await User.query().get()).all()
        expect(all.some(u => u.getAttribute('email') === 'creator@itta.demo')).toBe(true)
        expect(all.some(u => u.getAttribute('email') === 'client@itta.demo')).toBe(true)

        // Designs/catalogs were created and belong to seeded creators (faker content).
        const creatorIds = seeded.filter(u => u.getAttribute('role') === 'creator').map(u => u.id)
        expect(creatorIds.length).toBeGreaterThanOrEqual(6)
        const designs = (await Design.query().whereIn('userId', creatorIds).get()).all()
        expect(designs.length).toBeGreaterThan(0)
        const titles = new Set(designs.map(d => d.getAttribute('title')))
        expect(titles.size).toBeGreaterThan(1) // non-deterministic
        expect(String(designs[0].getAttribute('imageUrl'))).not.toMatch(/picsum\.photos\/id\//)

        // Catalogs exist for seeded creators; marketplace/orders/inbox queries
        // must run without error (exact counts depend on probabilistic seeding
        // + pre-existing rows in a shared test DB).
        expect((await Catalog.query().whereIn('userId', creatorIds).get()).all().length).toBeGreaterThan(0)
        expect((await MarketListing.query().get()).all().length).toBeGreaterThan(0)
        await Job.query().get()
        await DirectSewRequest.query().get()
    })
})
