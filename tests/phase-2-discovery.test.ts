import { describe, expect, it } from 'vitest'

import CatalogResource from 'src/app/http/resources/CatalogResource'
import DesignResource from 'src/app/http/resources/DesignResource'
import FabricResource from 'src/app/http/resources/FabricResource'

const timestamp = new Date('2026-06-07T10:20:30.000Z')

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
})
