import { json, persist } from './IttaDemoSeederSupport'

import { Accessory } from 'src/app/models/Accessory'
import { Catalog } from 'src/app/models/Catalog'
import { CatalogFactory } from '../factories/CatalogFactory'
import { Design } from 'src/app/models/Design'
import { DesignFactory } from '../factories/DesignFactory'
import { Fabric } from 'src/app/models/Fabric'
import { MarketListing } from 'src/app/models/MarketListing'
import type { Model } from '@arkstack/database'
import { ReadyMadeProduct } from 'src/app/models/ReadyMadeProduct'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'

// name, imageId, price, category, sizes, location, rating, reviewCount, soldCount
const readyMadeProducts = [
    ['Embroidered Agbada Set', 1023, 145000, 'Agbada', ['M', 'L', 'XL'], 'Lagos', 4.8, 64, 180],
    ['Slim-fit Kaftan', 1035, 62000, 'Kaftan', ['S', 'M', 'L'], 'Abuja', 4.6, 41, 120],
    ['Ankara Flare Gown', 1042, 78000, 'Gown', ['S', 'M', 'L'], 'Lagos', 4.7, 52, 95],
    ['Senator Two-Piece', 1056, 88000, 'Two-Piece', ['M', 'L', 'XL'], 'Ibadan', 4.5, 33, 76],
    ['Linen Casual Shirt', 1063, 32000, 'Shirt', ['S', 'M', 'L', 'XL'], 'Port Harcourt', 4.4, 88, 210],
] as const

// name, imageId, price, category, location, rating, reviewCount, soldCount
const accessories = [
    ['Beaded Coral Cap', 1071, 24000, 'Cap', 'Lagos', 4.6, 22, 70],
    ['Leather Tote Bag', 1078, 46000, 'Bag', 'Abuja', 4.7, 31, 58],
    ['Aso-Oke Gele Wrap', 1083, 18000, 'Wrap', 'Ibadan', 4.5, 17, 64],
    ['Handcrafted Beads Set', 1090, 30000, 'Beads', 'Lagos', 4.8, 26, 49],
] as const

const designSwatches = [
    'linear-gradient(135deg,#1f2937,#4b5563)',
    'linear-gradient(135deg,#7c3aed,#db2777)',
    'linear-gradient(135deg,#0f766e,#14b8a6)',
    'linear-gradient(135deg,#b45309,#f59e0b)',
]

const designs = [
    ['esther@example.com', 'Ankara Suit Jacket', 45000, 4.7, 128, 'men', 'Lagos', 'Traditional', ['S', 'M', 'L'], 1011, 0.83, 'DES-114233', 'Structured Ankara jacket with modern lapel.'],
    ['kelechi@example.com', 'Casual Kaftan', 38000, 4.6, 95, 'men', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 1025, 0.7, 'DES-882901', 'Relaxed kaftan with bold print.'],
    ['zainab@example.com', 'Minimal Linen Set', 52000, 4.8, 64, 'women', 'Abuja', 'Formal', ['S', 'M'], 1005, 0.77, 'DES-553781', 'Clean linen set with structured finish.'],
    ['ify@example.com', 'Streetwear Co-ord', 41000, 4.5, 142, 'unisex', 'Lagos', 'Street', ['M', 'L', 'XL'], 1047, 0.67, 'DES-671204', 'Relaxed streetwear co-ord with tapered fit.'],
    ['esther@example.com', 'Classic Two-Piece', 47000, 4.4, 88, 'men', 'Lagos', 'Formal', ['S', 'M', 'L'], 1050, 0.71, 'DES-990114', 'Structured two-piece set with refined collar.'],
    ['zainab@example.com', 'Weekend Kaftan', 36000, 4.3, 57, 'women', 'Ibadan', 'Casual', ['M', 'L'], 1062, 0.79, 'DES-330941', 'Lightweight kaftan with easy fit.'],
    ['ify@example.com', 'Ankara Midi Dress', 52000, 4.7, 173, 'women', 'Abuja', 'Traditional', ['S', 'M', 'L'], 1074, 0.73, 'DES-441207', 'Midi dress with classic Ankara print.'],
    ['esther@example.com', 'Tailored Work Set', 61000, 4.9, 64, 'women', 'Lagos', 'Formal', ['S', 'M'], 1084, 0.67, 'DES-551882', 'Clean lines for office-ready tailoring.'],
    ['zainab@example.com', 'Bridal Lace Gown', 120000, 4.8, 36, 'women', 'Lagos', 'Bridal', ['M', 'L'], 1080, 0.61, 'DES-883402', 'Full-length lace gown with fitted bodice.'],
    ['kelechi@example.com', 'Relaxed Linen Shirt', 29000, 4.2, 112, 'men', 'Ibadan', 'Casual', ['M', 'L', 'XL'], 1081, 0.81, 'DES-663908', 'Breathable linen shirt with minimal detailing.'],
    ['adekunle@example.com', 'Kids Ankara Set', 18000, 4.6, 41, 'kids', 'Lagos', 'Traditional', ['XS', 'S'], 1069, 0.77, 'DES-220511', 'Two-piece Ankara set tailored for kids.'],
    ['adekunle@example.com', 'Kids Casual Set', 15000, 4.4, 29, 'kids', 'Ibadan', 'Casual', ['XS', 'S'], 1021, 0.73, 'DES-771902', 'Comfortable casual set for everyday wear.'],
    ['zainab@example.com', 'Velvet Evening Dress', 88000, 4.7, 52, 'women', 'Lagos', 'Formal', ['S', 'M'], 1038, 0.67, 'DES-441900', 'Deep velvet dress with elegant drape.'],
    ['ify@example.com', 'Minimal Two-Piece Set', 54000, 4.5, 68, 'unisex', 'Abuja', 'Casual', ['M', 'L'], 1044, 0.77, 'DES-118702', 'Minimal co-ord with relaxed fit.'],
    ['esther@example.com', 'Corporate Shift Dress', 62000, 4.8, 94, 'women', 'Lagos', 'Formal', ['S', 'M', 'L'], 1052, 0.73, 'DES-510993', 'Clean shift dress for office wear.'],
    ['kelechi@example.com', 'Textured Kaftan', 39000, 4.3, 61, 'men', 'Ibadan', 'Traditional', ['M', 'L', 'XL'], 1066, 0.79, 'DES-668200', 'Textured kaftan with contrast collar.'],
    ['zainab@example.com', 'Bridal Reception Gown', 135000, 4.9, 22, 'women', 'Abuja', 'Bridal', ['M', 'L'], 1070, 0.61, 'DES-778120', 'Reception gown with hand-finished lace.'],
    ['ify@example.com', 'Relaxed Work Shirt', 27000, 4.4, 104, 'men', 'Lagos', 'Corporate', ['M', 'L', 'XL'], 1081, 0.81, 'DES-320145', 'Lightweight shirt with soft structure.'],
    ['esther@example.com', 'Weekend Maxi Dress', 46000, 4.6, 73, 'women', 'Port Harcourt', 'Casual', ['S', 'M', 'L'], 1087, 0.71, 'DES-104590', 'Soft maxi dress for weekend styling.'],
    ['adekunle@example.com', 'Kids Linen Set', 17000, 4.5, 35, 'kids', 'Lagos', 'Casual', ['XS', 'S'], 1088, 0.77, 'DES-209610', 'Light linen set for kids.'],
] as const

// name, tag, imageId, pricePerUnit, category, unit, tags, description
const fabrics = [
    ['Ankara Print Classic', 'FAB-445122', 1067, 12000, 'ankara', 'yard', ['Ankara', 'Cotton'], 'Bold print cotton fabric for formal wear.'],
    ['Lace Floral Gold', 'FAB-998321', 1025, 18000, 'lace', 'yard', ['Lace', 'Premium'], 'Floral lace with gold thread.'],
    ['Cotton Poplin White', 'FAB-337420', 1060, 9000, 'guinea', '5 yards', ['Cotton', 'Everyday'], 'Crisp poplin suitable for shirts and dresses.'],
    ['Silk Satin Blush', 'FAB-551209', 1084, 24000, 'silk', 'yard', ['Silk', 'Premium'], 'Smooth satin with soft drape.'],
    ['Adire Indigo', 'FAB-774512', 1018, 15000, 'aso-oke', 'yard', ['Adire', 'Traditional'], 'Hand-dyed indigo fabric with bold motifs.'],
    ['Crepe Olive', 'FAB-620118', 1033, 13000, 'chiffon', 'yard', ['Crepe', 'Lightweight'], 'Light crepe with gentle texture.'],
    ['Tweed Charcoal', 'FAB-902311', 1057, 22000, 'denim', 'piece', ['Tweed', 'Corporate'], 'Structured tweed for jackets and skirts.'],
    ['Organza Silver', 'FAB-447610', 1027, 26000, 'chiffon', 'yard', ['Organza', 'Bridal'], 'Sheer organza for layered gowns.'],
] as const

const fabricSwatch = 'linear-gradient(135deg,#0f766e,#14b8a6)'

export class IttaDemoDiscoverySeeder extends Seeder {
    public async run (): Promise<void> {
        await Design.transaction(async () => {
            // One signature catalog per creator that owns demo designs.
            const catalogByEmail = new Map<string, Catalog>()
            const creatorEmails = [...new Set(designs.map(([email]) => email))]

            for (const email of creatorEmails) {
                const creator = await User.query().where({ email }).firstOrFail()
                const name = `${creator.getAttribute('name')} Signature`
                const attributes = {
                    userId: creator.id,
                    name,
                    visibility: 'public',
                    previewSwatches: json(designSwatches.slice(0, 2)),
                }
                const existing = await Catalog.query()
                    .where({ userId: creator.id })
                    .where({ name })
                    .first()
                const catalog = await persist(existing, attributes, async () => {
                    return await Catalog.factory<CatalogFactory>().create(attributes as never)
                })
                await catalog.makeFashionId()
                catalogByEmail.set(email, catalog)
            }

            for (const [index, seed] of designs.entries()) {
                const [email, title, price, rating, soldCount, audience, location, category, sizes, imageId, imageRatio, tag, description] = seed
                const creator = await User.query().where({ email }).firstOrFail()
                const catalog = catalogByEmail.get(email)!
                const imageUrl = `https://picsum.photos/id/${imageId}/600/820`
                const attributes = {
                    userId: creator.id,
                    catalogId: catalog.id,
                    designerName: creator.getAttribute('name'),
                    title,
                    price,
                    swatch: designSwatches[index % designSwatches.length],
                    rating,
                    reviewCount: Math.round(rating * 18),
                    soldCount,
                    isPremium: false,
                    audience,
                    location,
                    category,
                    sizes: json(sizes),
                    variants: json([]),
                    imageUrl,
                    imageRatio,
                    tag,
                    description,
                    images: json([imageUrl]),
                }
                const existing = await Design.query().where({ tag }).first()
                const design = await persist(existing, attributes, async () => {
                    return await Design.factory<DesignFactory>().create(attributes as never)
                })
                await design.makeFashionId()
            }

            const amina = await User.query().where({ email: 'amina@example.com' }).firstOrFail()
            for (const seed of fabrics) {
                const [name, tag, imageId, pricePerUnit, category, unit, tags, description] = seed
                const imageUrl = `https://picsum.photos/id/${imageId}/600/600`
                const attributes = {
                    userId: amina.id,
                    name,
                    tag,
                    category,
                    unit,
                    swatch: fabricSwatch,
                    imageUrl,
                    images: json([imageUrl]),
                    pricePerUnit,
                    sellerLocation: amina.getAttribute('location') ?? 'Lagos',
                    rating: 4.6,
                    reviewCount: 24,
                    soldCount: 60,
                    colorVariants: json([]),
                    tags: json(tags),
                    description,
                }
                const existing = await Fabric.query().where({ tag }).first()
                const fabric = await persist(existing, attributes, async () => {
                    return await new Fabric().fill(attributes).save()
                })
                await fabric.makeFashionId()

                await this.upsertListing(amina.id, 'fabric', 'Fabric', fabric.id, {
                    name, category, price: pricePerUnit,
                    sellerLocation: attributes.sellerLocation, rating: 4.6, reviewCount: 24, soldCount: 60,
                })
            }

            const esther = await User.query().where({ email: 'esther@example.com' }).firstOrFail()
            for (const seed of readyMadeProducts) {
                const [name, imageId, price, category, sizes, location, rating, reviewCount, soldCount] = seed
                const imageUrl = `https://picsum.photos/id/${imageId}/600/760`
                const attributes = {
                    name, category, price,
                    sizes: json(sizes),
                    swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
                    imageUrl, images: json([imageUrl]), variants: json([]),
                    sellerLocation: location, rating, reviewCount, soldCount,
                }
                const existing = await ReadyMadeProduct.query().where({ name }).first()
                const product = await persist(existing, attributes, async () => {
                    return await new ReadyMadeProduct().fill(attributes).save()
                })
                await product.makeFashionId()

                await this.upsertListing(esther.id, 'ready-made', 'ReadyMadeProduct', product.id, {
                    name, category, price, sellerLocation: location, rating, reviewCount, soldCount,
                })
            }

            const kelechi = await User.query().where({ email: 'kelechi@example.com' }).firstOrFail()
            for (const seed of accessories) {
                const [name, imageId, price, category, location, rating, reviewCount, soldCount] = seed
                const imageUrl = `https://picsum.photos/id/${imageId}/600/600`
                const attributes = {
                    name, category, price,
                    swatch: 'linear-gradient(135deg,#7c3aed,#db2777)',
                    imageUrl, images: json([imageUrl]), variants: json([]),
                    sellerLocation: location, rating, reviewCount, soldCount,
                }
                const existing = await Accessory.query().where({ name }).first()
                const product = await persist(existing, attributes, async () => {
                    return await new Accessory().fill(attributes).save()
                })
                await product.makeFashionId()

                await this.upsertListing(kelechi.id, 'accessory', 'Accessory', product.id, {
                    name, category, price, sellerLocation: location, rating, reviewCount, soldCount,
                })
            }
        })
    }

    private async upsertListing (
        userId: string,
        kind: string,
        listableType: string,
        listableId: string,
        fields: { name: string, category: string, price: number, sellerLocation: string, rating: number, reviewCount: number, soldCount: number },
    ): Promise<void> {
        const attributes = { userId, kind, listableType, listableId, ...fields }
        const existing = await MarketListing.query().where({ listableType, listableId }).first()
        await persist(existing as Model | null, attributes, async () => {
            return await new MarketListing().fill(attributes).save()
        })
    }
}
