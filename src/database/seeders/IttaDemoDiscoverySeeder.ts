import { Accessory } from 'src/app/models/Accessory'
import { AccessoryFactory } from '../factories/AccessoryFactory'
import { Catalog } from 'src/app/models/Catalog'
import { CatalogFactory } from '../factories/CatalogFactory'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Design } from 'src/app/models/Design'
import { DesignFactory } from '../factories/DesignFactory'
import { Fabric } from 'src/app/models/Fabric'
import { FabricFactory } from '../factories/FabricFactory'
import { MarketListing } from 'src/app/models/MarketListing'
import type { Model } from '@arkstack/database'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { ReadyMadeProductFactory } from '../factories/ReadyMadeProductFactory'
import { Seeder } from '@arkstack/database'
import type { User } from 'src/app/models/User'

/**
 * Discovery content — catalogs, designs, fabrics, and marketplace listings.
 *
 * Nothing about the CONTENT is hard-coded: titles, prices, images, categories,
 * descriptions etc. all come from the model factories (faker), so every fresh
 * seed produces different, realistic data. The tailors are whoever the identity
 * seeder produced (queried by role, not by email); we just decide who owns what.
 */
const DESIGNS_PER_TAILOR = 6
const FABRIC_COUNT = 8
const READY_MADE_COUNT = 5
const ACCESSORY_COUNT = 4

export class IttaDemoDiscoverySeeder extends Seeder {
    public async run (): Promise<void> {
        await Design.transaction(async () => {
            const tailors = (await TailorProfile.query().with('user').get()).all()
            const users = tailors
                .map(profile => profile.getAttribute('user') as User | undefined)
                .filter((user): user is User => Boolean(user))

            // Every tailor gets a signature catalog + a handful of faker designs.
            for (const user of users) {
                if (await Catalog.query().where({ userId: user.id }).first()) continue

                const catalog = await Catalog.factory<CatalogFactory>().create({
                    userId: user.id,
                    name: `${user.getAttribute('name')} Signature`,
                    visibility: 'public',
                } as never)
                await catalog.makeFashionId()

                for (let i = 0; i < DESIGNS_PER_TAILOR; i++) {
                    const design = await Design.factory<DesignFactory>().create({
                        userId: user.id,
                        catalogId: catalog.id,
                        designerName: user.getAttribute('name'),
                    } as never)
                    await design.makeFashionId()
                }
            }

            // Spread the marketplace across the first few tailors (one kind each).
            const [fabricSeller, readyMadeSeller, accessorySeller] = [users[0], users[1] ?? users[0], users[2] ?? users[0]]

            if (fabricSeller && !(await Fabric.query().where({ userId: fabricSeller.id }).first())) {
                for (let i = 0; i < FABRIC_COUNT; i++) {
                    const fabric = await Fabric.factory<FabricFactory>().create({
                        userId: fabricSeller.id,
                        sellerLocation: fabricSeller.getAttribute('location') ?? 'Lagos',
                    } as never)
                    await fabric.makeFashionId()
                    await this.listFor(fabricSeller.id, 'fabric', fabric)
                }
            }

            if (readyMadeSeller && !(await MarketListing.query().where({ userId: readyMadeSeller.id, kind: 'ready-made' }).first())) {
                for (let i = 0; i < READY_MADE_COUNT; i++) {
                    const product = await ReadyMadeProduct.factory<ReadyMadeProductFactory>().create({} as never)
                    await product.makeFashionId()
                    await this.listFor(readyMadeSeller.id, 'ready-made', product)
                }
            }

            if (accessorySeller && !(await MarketListing.query().where({ userId: accessorySeller.id, kind: 'accessory' }).first())) {
                for (let i = 0; i < ACCESSORY_COUNT; i++) {
                    const accessory = await Accessory.factory<AccessoryFactory>().create({} as never)
                    await accessory.makeFashionId()
                    await this.listFor(accessorySeller.id, 'accessory', accessory)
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
