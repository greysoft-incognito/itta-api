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
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import type { User } from 'src/app/models/User'
import { faker } from './IttaDemoSeederSupport'

/**
 * Discovery content — catalogs, designs, and the marketplace (fabrics,
 * ready-made products, accessories).
 *
 * Nothing about the CONTENT is hard-coded: titles, prices, images, categories,
 * descriptions etc. all come from the model factories (faker), so every fresh
 * seed produces different, realistic data. Ownership follows the roles the
 * identity seeder produced (queried by role, not by email):
 *   - tailors own catalogs + designs (2–5 catalogs, each 5–10 designs);
 *   - sellers own the marketplace — every seller stocks fabrics, ready-made
 *     products, and accessories, each with a MarketListing index row.
 */
const CATALOGS_MIN = 2
const CATALOGS_MAX = 5
const DESIGNS_MIN = 5
const DESIGNS_MAX = 10
const FABRICS_PER_SELLER = [3, 6] as const
const READY_MADE_PER_SELLER = [3, 6] as const
const ACCESSORIES_PER_SELLER = [2, 4] as const

export class IttaDemoDiscoverySeeder extends Seeder {
    public async run (): Promise<void> {
        await Design.transaction(async () => {
            await this.seedTailorCatalogs()
            await this.seedSellerMarketplace()
        })
    }

    /** Every tailor gets 2–5 catalogs, each holding 5–10 faker designs. */
    private async seedTailorCatalogs (): Promise<void> {
        const tailors = (await TailorProfile.query().with('user').get()).all()

        for (const profile of tailors) {
            const user = profile.getAttribute('user') as User | undefined
            if (!user) continue
            // Idempotent: skip a tailor who already has catalogs.
            if (await Catalog.query().where({ userId: user.id }).first()) continue

            const catalogCount = faker.number.int({ min: CATALOGS_MIN, max: CATALOGS_MAX })
            for (let c = 0; c < catalogCount; c++) {
                const catalog = await Catalog.factory<CatalogFactory>().create({
                    userId: user.id,
                    name: `${user.getAttribute('name')} — ${faker.commerce.department()}`,
                    visibility: faker.helpers.arrayElement(['public', 'public', 'premium']),
                } as never)
                await catalog.makeFashionId()

                const designCount = faker.number.int({ min: DESIGNS_MIN, max: DESIGNS_MAX })
                for (let d = 0; d < designCount; d++) {
                    const design = await Design.factory<DesignFactory>().create({
                        userId: user.id,
                        catalogId: catalog.id,
                        designerName: user.getAttribute('name'),
                    } as never)
                    await design.makeFashionId()
                }
            }
        }
    }

    /** Every seller stocks fabrics + ready-made products + accessories, each listed. */
    private async seedSellerMarketplace (): Promise<void> {
        const sellers = (await SellerProfile.query().with('user').get()).all()

        for (const profile of sellers) {
            const user = profile.getAttribute('user') as User | undefined
            if (!user) continue
            // Idempotent: skip a seller who already has listings.
            if (await MarketListing.query().where({ userId: user.id }).first()) continue

            const location = (profile.getAttribute('location') as string | undefined)
                ?? (user.getAttribute('location') as string | undefined)
                ?? 'Lagos'

            for (let i = 0; i < faker.number.int({ min: FABRICS_PER_SELLER[0], max: FABRICS_PER_SELLER[1] }); i++) {
                const fabric = await Fabric.factory<FabricFactory>().create({
                    userId: user.id,
                    sellerLocation: location,
                } as never)
                await fabric.makeFashionId()
                await this.listFor(user.id, 'fabric', fabric)
            }

            for (let i = 0; i < faker.number.int({ min: READY_MADE_PER_SELLER[0], max: READY_MADE_PER_SELLER[1] }); i++) {
                const product = await ReadyMadeProduct.factory<ReadyMadeProductFactory>().create({} as never)
                await product.makeFashionId()
                await this.listFor(user.id, 'ready-made', product)
            }

            for (let i = 0; i < faker.number.int({ min: ACCESSORIES_PER_SELLER[0], max: ACCESSORIES_PER_SELLER[1] }); i++) {
                const accessory = await Accessory.factory<AccessoryFactory>().create({} as never)
                await accessory.makeFashionId()
                await this.listFor(user.id, 'accessory', accessory)
            }
        }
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
