import { fakerEN_NG } from '@faker-js/faker'
import { pictwoImage } from '@pictwo/faker'

import { Collection, CollectionItemRef } from 'src/app/models/Collection'
import { Design } from 'src/app/models/Design'
import { Seeder } from '@arkstack/database'

const faker = { ...fakerEN_NG, image: pictwoImage() }

interface CollectionSeed {
  slug: string
  title: string
  subtitle?: string
  tagLabel?: string
  tagTone?: string
  heroBg?: string
  feed?: string
  /** How many real designs to curate into this collection (editorial only). */
  picks?: number
  relatedSlugs?: string[]
  expiresInHours?: number
}

const EDITORIAL: CollectionSeed[] = [
  {
    slug: 'spotlight-1',
    title: 'The Wedding Edit',
    subtitle: 'Ivory, pearl & ceremonial gold — picked for the aisle',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-3', 'spotlight-5'],
  },
  {
    slug: 'spotlight-2',
    title: 'Senator & Suit',
    subtitle: 'Tailored cuts for the office, the boardroom, the night out',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-4', 'spotlight-6'],
  },
  {
    slug: 'spotlight-3',
    title: 'Heritage Aso-Oke',
    subtitle: 'Traditional weaves reimagined for the modern wardrobe',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-1', 'spotlight-5'],
  },
  {
    slug: 'spotlight-4',
    title: 'Modern Cuts',
    subtitle: 'Clean lines, contemporary silhouettes',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-2', 'spotlight-6'],
  },
  {
    slug: 'spotlight-5',
    title: 'Bold Statements',
    subtitle: 'For the wearer who walks into the room first',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-1', 'spotlight-3'],
  },
  {
    slug: 'spotlight-6',
    title: 'Everyday Luxe',
    subtitle: 'Quiet refinement, day to day',
    tagLabel: 'Spotlight',
    tagTone: 'gold',
    picks: 4,
    relatedSlugs: ['spotlight-2', 'spotlight-4'],
  },
  {
    slug: 'flash-sale-weekend',
    title: 'Weekend Flash Sale',
    subtitle: 'Five looks, dropped prices, ending soon',
    tagLabel: 'Flash Sale',
    tagTone: 'coral',
    heroBg: 'linear-gradient(135deg, #2070ff, #1850c0, #103090)',
    picks: 5,
    expiresInHours: 36,
  },
]

const FEEDS: CollectionSeed[] = [
  {
    slug: 'trending-designs',
    title: 'Trending designs',
    subtitle: "What's moving on Itta right now",
    tagLabel: 'Trending',
    tagTone: 'coral',
    heroBg: 'linear-gradient(135deg, #1a1a3a, #3a1a5a, #5a2070)',
    feed: 'trending-designs',
  },
  {
    slug: 'picked-for-you',
    title: 'Picked for you',
    subtitle: 'Curated from what you save, view, and search',
    tagLabel: "Editor's Pick",
    tagTone: 'gold',
    heroBg: 'linear-gradient(135deg, #2a1a08, #6a3f1a, #8b5a2b)',
    feed: 'picked-for-you',
  },
  {
    slug: 'fresh-fabrics',
    title: 'Fresh fabrics',
    subtitle: 'Newly listed by sellers across Nigeria',
    tagLabel: 'New In',
    tagTone: 'teal',
    heroBg: 'linear-gradient(135deg, #0d3a3a, #1a5a5a, #2a7a7a)',
    feed: 'fresh-fabrics',
  },
]

/**
 * Seeds curated collections backing `/c/:slug`, replacing the frontend's
 * collections-mock. Editorial collections curate real seeded designs (faker
 * imagery); feed collections load live. Idempotent per slug.
 */
export class IttaDemoCollectionSeeder extends Seeder {
  public async run(): Promise<void> {
    // Pool of real, image-bearing designs to curate from.
    const pool = (await Design.query().whereNotNull('imageUrl').limit(60).get()).all()
    let cursor = 0
    let position = 0

    for (const seed of EDITORIAL) {
      const existing = await Collection.query().where({ slug: seed.slug }).first()
      const chosen = pool.slice(cursor, cursor + (seed.picks ?? 4))

      cursor += seed.picks ?? 4
      const items: CollectionItemRef[] = chosen.map((d) => ({
        kind: 'design',
        id: d.id,
        preview: {
          title: String(d.getAttribute('title') ?? 'Design'),
          price: Number(d.getAttribute('price') ?? 0),
          imageUrl: (d.getAttribute('imageUrl') as string) ?? undefined,
          swatch: (d.getAttribute('swatch') as string) ?? undefined,
          rating: faker.number.float({ min: 4.4, max: 5, fractionDigits: 1 }),
        },
      }))

      // Already there (e.g. a CarouselSeeder spotlight): only add the demo picks.
      if (existing) {
        if (!existing.items?.length) await existing.fill({ items }).save()
        position++
        continue
      }

      await new Collection()
        .fill({
          slug: seed.slug,
          title: seed.title,
          subtitle: seed.subtitle,
          heroImageUrl: seed.heroBg ? null : faker.image.africanFashion({ seed: seed.slug }),
          heroBg: seed.heroBg ?? null,
          tagLabel: seed.tagLabel,
          tagTone: seed.tagTone,
          items,
          relatedSlugs: seed.relatedSlugs ?? null,
          expiresAt: seed.expiresInHours
            ? new Date(Date.now() + seed.expiresInHours * 3_600_000).toISOString()
            : null,
          position: position++,
          published: true,
        })
        .save()
    }

    for (const seed of FEEDS) {
      if (await Collection.query().where({ slug: seed.slug }).first()) {
        position++
        continue
      }
      await new Collection()
        .fill({
          slug: seed.slug,
          title: seed.title,
          subtitle: seed.subtitle,
          heroBg: seed.heroBg ?? null,
          tagLabel: seed.tagLabel,
          tagTone: seed.tagTone,
          feed: seed.feed,
          items: [],
          position: position++,
          published: true,
        })
        .save()
    }
  }
}
