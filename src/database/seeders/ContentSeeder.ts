import { ContentEntry, ContentType } from 'src/app/models/ContentEntry'

import { Seeder } from '@arkstack/database'

interface ContentSeed {
    type: ContentType
    slug: string
    data: Record<string, unknown>
}

/**
 * Seeds the remotely-managed landing-page content. Mirrors the shapes the
 * frontend currently hard-codes (hero slides, browse categories) and adds the
 * FAQ and trust-metric content the marketing surfaces need. Idempotent: each
 * entry is matched by slug and refreshed in place.
 */
export class ContentSeeder extends Seeder {
    public async run (): Promise<void> {
        const seeds: ContentSeed[] = [
            ...this.heroSlides(),
            ...this.categories(),
            ...this.faqs(),
            ...this.trustMetrics(),
        ]

        const positions: Record<string, number> = {}
        for (const seed of seeds) {
            const position = positions[seed.type] = (positions[seed.type] ?? 0)
            positions[seed.type] += 1

            const attributes = { type: seed.type, slug: seed.slug, data: seed.data, position, active: true }
            const existing = await ContentEntry.query().where({ slug: seed.slug }).first()

            if (existing) await existing.fill(attributes).save()
            else await new ContentEntry().fill(attributes).save()
        }
    }

    private heroSlides (): ContentSeed[] {
        return [
            {
                type: 'hero_slide', slug: 'hero-royal-agbada',
                data: {
                    tag: '⚡ Featured creator', tagTone: 'gold',
                    title: 'Royal Agbada Collection', sub: '12 new designs · Agbada · Kaftan specialist',
                    bg: 'linear-gradient(135deg, #2A1A08, #4A3018, #8A6030)', href: '/creators?filter=top',
                },
            },
            {
                type: 'hero_slide', slug: 'hero-aso-ebi',
                data: {
                    tag: 'New season', tagTone: 'coral',
                    title: 'Aso-Ebi, reimagined', sub: 'Curated fabrics for your next owambe',
                    bg: 'linear-gradient(135deg, #3A0A1A, #7A1030)', href: '/marketplace?kind=fabric',
                },
            },
            {
                type: 'hero_slide', slug: 'hero-made-to-measure',
                data: {
                    tag: 'Trusted makers', tagTone: 'teal',
                    title: 'Made-to-measure, delivered', sub: 'Verified tailors · escrow-protected orders',
                    bg: 'linear-gradient(135deg, #08231F, #0E4A3A)', href: '/creators',
                },
            },
        ]
    }

    private categories (): ContentSeed[] {
        const tiles = [
            { key: 'agbada', label: 'Agbada', emoji: '👘', tone: 'bg-gold-light' },
            { key: 'kaftan', label: 'Kaftan', emoji: '🧥', tone: 'bg-coral-light' },
            { key: 'gown', label: 'Gown', emoji: '👗', tone: 'bg-teal-light' },
            { key: 'ankara', label: 'Ankara', emoji: '🎨', tone: 'bg-purple-light' },
            { key: 'accessories', label: 'Accessories', emoji: '👜', tone: 'bg-blue-light' },
        ]

        return tiles.map(tile => ({ type: 'category', slug: `category-${tile.key}`, data: tile }))
    }

    private faqs (): ContentSeed[] {
        const items = [
            {
                question: 'How do I order a custom outfit?',
                answer: 'Browse creators or designs, pick a style, share your measurements, and place a request. Your payment is held in escrow until you confirm delivery.',
            },
            {
                question: 'How does payment and escrow work?',
                answer: 'We hold your payment securely until the order is delivered and approved, so funds are only released to the creator once you are satisfied.',
            },
            {
                question: 'What is Itta Plus?',
                answer: 'Itta Plus unlocks premium catalogs and designs, early access to drops, and member-only pricing across the marketplace.',
            },
            {
                question: 'How are creators verified?',
                answer: 'Creators complete identity verification and build a track record of completed, on-time orders that feeds their reliability score.',
            },
        ]

        return items.map((item, index) => ({ type: 'faq', slug: `faq-${index + 1}`, data: item }))
    }

    private trustMetrics (): ContentSeed[] {
        const metrics = [
            { label: 'Verified creators', value: '1,200+' },
            { label: 'Orders delivered', value: '48k+' },
            { label: 'Average rating', value: '4.8/5' },
            { label: 'Cities covered', value: '36' },
        ]

        return metrics.map((metric, index) => ({ type: 'trust_metric', slug: `trust-metric-${index + 1}`, data: metric }))
    }
}
