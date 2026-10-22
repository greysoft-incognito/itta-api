import { CarouselSlide } from 'src/app/models/CarouselSlide'
import { Collection } from 'src/app/models/Collection'
import { Media } from 'src/app/models/Media'
import { Seeder } from '@arkstack/database'
import { Storage } from '@arkstack/filesystem'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { optimizeImage } from 'src/app/support/images'
import { readFile } from 'node:fs/promises'

/** This seeder's images ship beside it: src/database/seeders/CarouselSeeder/. */
const IMAGE_DIR = path.join(process.cwd(), 'src/database/seeders/CarouselSeeder')

/**
 * The launch slides. Each custom banner fronts a spotlight collection of the
 * same name, which the slide links to; admins curate the collection's designs.
 */
const SPOTLIGHTS = [
  {
    slug: 'spotlight-1',
    image: 'spotlight-1.png',
    title: 'The Wedding Edit',
    subtitle: 'Ivory, pearl & ceremonial gold, picked for the aisle',
    relatedSlugs: ['spotlight-3', 'spotlight-5'],
  },
  {
    slug: 'spotlight-2',
    image: 'spotlight-2.png',
    title: 'Senator & Suit',
    subtitle: 'Tailored cuts for the office, the boardroom, the night out',
    relatedSlugs: ['spotlight-4', 'spotlight-6'],
  },
  {
    slug: 'spotlight-3',
    image: 'spotlight-3.png',
    title: 'Heritage Aso-Oke',
    subtitle: 'Traditional weaves reimagined for the modern wardrobe',
    relatedSlugs: ['spotlight-1', 'spotlight-5'],
  },
  {
    slug: 'spotlight-4',
    image: 'spotlight-4.png',
    title: 'Modern Cuts',
    subtitle: 'Clean lines, contemporary silhouettes',
    relatedSlugs: ['spotlight-2', 'spotlight-6'],
  },
  {
    slug: 'spotlight-5',
    image: 'spotlight-5.png',
    title: 'Bold Statements',
    subtitle: 'For the wearer who walks into the room first',
    relatedSlugs: ['spotlight-1', 'spotlight-3'],
  },
  {
    slug: 'spotlight-6',
    image: 'spotlight-6.png',
    title: 'Everyday Luxe',
    subtitle: 'Quiet refinement, day to day',
    relatedSlugs: ['spotlight-2', 'spotlight-4'],
  },
]

/**
 * CarouselSeeder
 *
 * Seeds the home hero carousel with the launch banners and the spotlight
 * collections they link to. Each banner is uploaded to the default storage disk
 * as a platform-owned Media record (no owner); slides reference it and the API
 * serves it through a signed URL, since the bucket is private. Runs only on an
 * empty carousel, so re-running never duplicates slides or overrides what
 * admins have set up; a spotlight collection that already exists is linked as
 * it is, not changed.
 */
export class CarouselSeeder extends Seeder {
  public async run(): Promise<void> {
    if (await CarouselSlide.query().first()) return

    let position = 0

    for (const spotlight of SPOTLIGHTS) {
      position++
      const media = await this.upload(spotlight.image)

      await this.ensureCollection(spotlight, position)

      await new CarouselSlide()
        .fill({
          title: spotlight.title,
          subtitle: spotlight.subtitle,
          tagLabel: 'Spotlight',
          tagTone: 'gold',
          imageMediaId: media.id,
          linkType: 'collection',
          linkTarget: spotlight.slug,
          position,
          active: true,
        })
        .save()
    }
  }

  /**
   * Create the spotlight's collection unless it already exists. Collections
   * store a hero image URL, which a private bucket can't serve, so the seeded
   * ones use a dark gradient; admins can set an image later.
   */
  private async ensureCollection(
    spotlight: (typeof SPOTLIGHTS)[number],
    position: number,
  ): Promise<void> {
    if (await Collection.query().where({ slug: spotlight.slug }).first()) return

    await new Collection()
      .fill({
        slug: spotlight.slug,
        title: spotlight.title,
        subtitle: spotlight.subtitle,
        heroBg: 'linear-gradient(135deg, #000000, #1A1A1A, #2A2A2A)',
        tagLabel: 'Spotlight',
        tagTone: 'gold',
        items: [],
        relatedSlugs: spotlight.relatedSlugs,
        position,
        published: true,
      })
      .save()
  }

  /**
   * Optimize one of this seeder's images to WebP, upload it, and record it as
   * platform-owned media.
   */
  private async upload(file: string): Promise<Media> {
    const disk = Storage.disk()
    const key = `carousel/${file.replace(/\.[^.]+$/u, '')}.webp`
    const { buffer: contents, mimeType } = await optimizeImage(
      await readFile(path.join(IMAGE_DIR, file)),
    )

    await disk.put(key, contents, { contentType: mimeType })

    // A re-seed after the slides were removed reuses the existing record.
    const existing = await Media.query().where({ objectKey: key }).first()

    if (existing) return existing

    return new Media()
      .fill({
        ownerId: null,
        disk: disk.diskName,
        objectKey: key,
        // Stored for reference only; reads go through a signed URL.
        url: await disk.getUrl(key),
        mimeType,
        byteSize: contents.byteLength,
        checksum: createHash('sha256').update(contents).digest('hex'),
        purpose: 'carousel',
        status: 'attached',
        variants: {},
      })
      .save()
  }
}
