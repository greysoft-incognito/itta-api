import { describe, expect, it } from 'vitest'

import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'

describe('Content config HTTP', () => {
    it('serves grouped, ordered landing-page content', async () => {
        const response = await apiRequest(app).get('/api/content')
        expect(response.status, response.text).toBe(200)

        const { heroSlides, categories, faqs, trustMetrics } = response.body.data
        expect(Array.isArray(heroSlides)).toBe(true)
        expect(heroSlides.length).toBeGreaterThan(0)
        expect(heroSlides[0]).toMatchObject({ id: expect.any(String), title: expect.any(String), tagTone: expect.any(String) })

        expect(categories.some((c: { key: string }) => c.key === 'agbada')).toBe(true)
        expect(faqs[0]).toMatchObject({ question: expect.any(String), answer: expect.any(String) })
        expect(trustMetrics[0]).toMatchObject({ label: expect.any(String), value: expect.any(String) })
    })
})
