import { describe, expect, it } from 'vitest'

import CatalogResource from 'src/app/http/resources/CatalogResource'
import DesignResource from 'src/app/http/resources/DesignResource'
import FabricResource from 'src/app/http/resources/FabricResource'
import MarketProductResource from 'src/app/http/resources/MarketProductResource'

const timestamp = new Date('2026-06-07T10:20:30.000Z')

/** Builds a MarketListing-shaped fixture whose relations resolve via getAttribute. */
function listingFixture (kind: string, listable: Record<string, unknown>, sellerName: string) {
    return {
        id: 'listing-1',
        kind,
        // rating/review/sold aggregates are owned by the listing.
        rating: listable.rating ?? null,
        reviewCount: listable.reviewCount ?? 0,
        soldCount: listable.soldCount ?? 0,
        createdAt: timestamp,
        updatedAt: timestamp,
        getAttribute (key: string) {
            if (key === 'listable') return listable
            if (key === 'user') return { getAttribute: () => sellerName }

            return undefined
        },
    }
}

describe('Phase 2 discovery contracts', () => {
    it('maps a design to the frontend Design contract', () => {
        const data = new DesignResource({
            id: 'design-1',
            fashionId: 'ITT-D-1A2B3C4D5E',
            userId: 'creator-1',
            catalogId: 'catalog-1',
            designerName: 'Esther Adebayo',
            title: 'Ankara Suit Jacket',
            price: 45000,
            swatch: 'linear-gradient(135deg,#1f2937,#4b5563)',
            rating: 4.7,
            reviewCount: 85,
            soldCount: 128,
            isPremium: false,
            sizes: ['S', 'M', 'L'],
            variants: [],
            images: ['https://example.com/a.jpg'],
            liked: '1',
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(data.fashionId).toBe('ITT-D-1A2B3C4D5E')
        expect(data.creatorId).toBe('creator-1')
        expect(data.creatorName).toBe('Esther Adebayo')
        expect(data.catalogId).toBe('catalog-1')
        expect(data.soldCount).toBe(128)
        expect(data.reviewCount).toBe(85)
        expect(data.isPremium).toBe(false)
        expect(data.bookmarked).toBe(true)
        expect(data).not.toHaveProperty('isBookmarked')
        expect(data).not.toHaveProperty('sewedCount')
        expect(JSON.parse(JSON.stringify(data)).createdAt).toBe(timestamp.toISOString())
    })

    it('maps a fabric to the frontend Fabric contract', () => {
        const data = new FabricResource({
            id: 'fabric-1',
            fashionId: 'ITT-F-9Z8Y7X6W5V',
            userId: 'seller-1',
            user: { name: 'Amina Okoye' },
            name: 'Ankara Print Classic',
            category: 'ankara',
            unit: 'yard',
            swatch: 'linear-gradient(135deg,#0f766e,#14b8a6)',
            pricePerUnit: 12000,
            sellerLocation: 'Lagos',
            rating: 4.6,
            reviewCount: 24,
            soldCount: 60,
            colorVariants: [],
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(data.fashionId).toBe('ITT-F-9Z8Y7X6W5V')
        expect(data.category).toBe('ankara')
        expect(data.unit).toBe('yard')
        expect(data.sellerName).toBe('Amina Okoye')
        expect(data.sellerLocation).toBe('Lagos')
        expect(data.soldCount).toBe(60)
        expect(data.bookmarked).toBe(false)
        expect(data).not.toHaveProperty('isBookmarked')
    })

    it('maps a catalog to the frontend Catalog contract with design count', () => {
        const data = new CatalogResource({
            id: 'catalog-1',
            fashionId: 'ITT-C-1122334455',
            userId: 'creator-1',
            name: 'Esther Adebayo Signature',
            visibility: 'public',
            designsCount: 4,
            previewSwatches: ['linear-gradient(135deg,#1f2937,#4b5563)'],
            createdAt: timestamp,
            updatedAt: timestamp,
        }).data()

        expect(data.fashionId).toBe('ITT-C-1122334455')
        expect(data.creatorId).toBe('creator-1')
        expect(data.visibility).toBe('public')
        expect(data.designCount).toBe(4)
        expect(data.previewSwatches).toHaveLength(1)
        expect(data).not.toHaveProperty('designs')
    })

    it('maps a ready-made listing to the unified MarketProduct contract', () => {
        const data = new MarketProductResource(listingFixture('ready-made', {
            name: 'Embroidered Agbada Set',
            category: 'Agbada',
            price: 145000,
            sizes: ['M', 'L', 'XL'],
            swatch: 'linear-gradient(135deg,#b45309,#f59e0b)',
            imageUrl: 'https://example.com/a.jpg',
            images: ['https://example.com/a.jpg'],
            variants: [],
            sellerLocation: 'Lagos',
            rating: 4.8,
            reviewCount: 64,
            soldCount: 180,
            fashionId: { value: 'ITT-R-1A2B3C4D5E' },
        }, 'Esther Adebayo')).data()

        expect(data.kind).toBe('ready-made')
        expect(data.fashionId).toBe('ITT-R-1A2B3C4D5E')
        expect(data.name).toBe('Embroidered Agbada Set')
        expect(data.price).toBe(145000)
        expect(data.unit).toBeNull()
        expect(data.sizes).toEqual(['M', 'L', 'XL'])
        expect(data.sellerName).toBe('Esther Adebayo')
        expect(data.soldCount).toBe(180)
    })

    it('maps a fabric listing using pricePerUnit, unit, and colorVariants', () => {
        const data = new MarketProductResource(listingFixture('fabric', {
            name: 'Ankara Print Classic',
            category: 'ankara',
            pricePerUnit: 12000,
            unit: 'yard',
            swatch: 'linear-gradient(135deg,#0f766e,#14b8a6)',
            colorVariants: [{ id: 'c1', label: 'Indigo', swatch: '#1e3a8a' }],
            sellerLocation: 'Lagos',
            fashionId: { value: 'ITT-F-9Z8Y7X6W5V' },
        }, 'Amina Okoye')).data()

        expect(data.kind).toBe('fabric')
        expect(data.fashionId).toBe('ITT-F-9Z8Y7X6W5V')
        expect(data.price).toBe(12000)
        expect(data.unit).toBe('yard')
        expect(data.variants).toHaveLength(1)
        expect(data.sellerName).toBe('Amina Okoye')
    })
})
