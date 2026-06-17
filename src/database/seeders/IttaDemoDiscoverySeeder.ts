import { Accessory } from 'src/app/models/Accessory'
import { AccessoryFactory } from '../factories/AccessoryFactory'
import { Catalog } from 'src/app/models/Catalog'
import { CatalogFactory } from '../factories/CatalogFactory'
import { Design } from 'src/app/models/Design'
import { DesignFactory } from '../factories/DesignFactory'
import { Fabric } from 'src/app/models/Fabric'
import { FabricFactory } from '../factories/FabricFactory'
import { MarketListing } from 'src/app/models/MarketListing'
import type { Model } from '@arkstack/database'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { ReadyMadeProductFactory } from '../factories/ReadyMadeProductFactory'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'

/**
 * Discovery content — catalogs, designs, fabrics, and marketplace listings.
 *
 * Nothing about the CONTENT is hard-coded: titles, prices, images, categories,
 * descriptions, etc. all come from the model factories (faker), so every fresh
 * seed produces different, realistic data. Only the OWNERSHIP/relationships are
 * pinned here (which creator owns which catalog, which seller lists what), and
 * the per-owner guards keep re-runs from ballooning.
 */
const DESIGN_CREATORS = [
    'esther@example.com',
    'kelechi@example.com',
    'zainab@example.com',
    'ify@example.com',
    'adekunle@example.com',
]

const DESIGNS_PER_CREATOR = 6
const FABRIC_COUNT = 8
const READY_MADE_COUNT = 5
const ACCESSORY_COUNT = 4

export class IttaDemoDiscoverySeeder extends Seeder {
    public async run (): Promise<void> {
        await Design.transaction(async () => {
            // One signature catalog + a handful of designs per demo creator.
            for (const email of DESIGN_CREATORS) {
                const creator = await User.query().where({ email }).first()
                if (!creator) continue
                if (await Catalog.query().where({ userId: creator.id }).first()) continue

                const catalog = await Catalog.factory<CatalogFactory>().create({
                    userId: creator.id,
                    name: `${creator.getAttribute('name')} Signature`,
                    visibility: 'public',
                } as never)
                await catalog.makeFashionId()

                for (let i = 0; i < DESIGNS_PER_CREATOR; i++) {
                    const design = await Design.factory<DesignFactory>().create({
                        userId: creator.id,
                        catalogId: catalog.id,
                        designerName: creator.getAttribute('name'),
                    } as never)
                    await design.makeFashionId()
                }
            }

            // Fabrics (seller: Amina) — Fabric carries `userId`.
            const amina = await User.query().where({ email: 'amina@example.com' }).first()
            if (amina && !(await Fabric.query().where({ userId: amina.id }).first())) {
                for (let i = 0; i < FABRIC_COUNT; i++) {
                    const fabric = await Fabric.factory<FabricFactory>().create({
                        userId: amina.id,
                        sellerLocation: amina.getAttribute('location') ?? 'Lagos',
                    } as never)
                    await fabric.makeFashionId()
                    await this.listFor(amina.id, 'fabric', fabric)
                }
            }

            // Ready-made products (seller: Esther) — listable owned via its listing.
            const esther = await User.query().where({ email: 'esther@example.com' }).first()
            if (esther && !(await MarketListing.query().where({ userId: esther.id, kind: 'ready-made' }).first())) {
                for (let i = 0; i < READY_MADE_COUNT; i++) {
                    const product = await ReadyMadeProduct.factory<ReadyMadeProductFactory>().create({} as never)
                    await product.makeFashionId()
                    await this.listFor(esther.id, 'ready-made', product)
                }
            }

            // Accessories (seller: Kelechi).
            const kelechi = await User.query().where({ email: 'kelechi@example.com' }).first()
            if (kelechi && !(await MarketListing.query().where({ userId: kelechi.id, kind: 'accessory' }).first())) {
                for (let i = 0; i < ACCESSORY_COUNT; i++) {
                    const accessory = await Accessory.factory<AccessoryFactory>().create({} as never)
                    await accessory.makeFashionId()
                    await this.listFor(kelechi.id, 'accessory', accessory)
                }
            }
        })
    }

    /** Create the marketplace listing for a listable, mirroring its display fields. */
    private async listFor (
        userId: string,
        kind: string,
        listable: Accessory | ReadyMadeProduct | Fabric,
    ): Promise<void> {
        const get = (key: string) => (listable as unknown as Model).getAttribute?.(key)
        await (listable.listing() as unknown as { make: (a: Record<string, unknown>) => { save: () => Promise<unknown> } })
            .make({
                userId,
                kind,
                name: get('name'),
                category: get('category'),
                price: get('price') ?? get('pricePerUnit'),
                sellerLocation: get('sellerLocation'),
                soldCount: get('soldCount') ?? 0,
            })
            .save()
    }
}
