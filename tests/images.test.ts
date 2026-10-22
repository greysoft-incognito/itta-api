import { describe, expect, it } from 'vitest'
import { inspectImageMime, optimizeImage } from 'src/app/support/images'

import { readFileSync } from 'node:fs'
import sharp from 'sharp'

describe('Image optimization', () => {
  it('stores a large PNG as a full-size WebP well under 500 KB', async () => {
    const input = readFileSync('src/database/seeders/CarouselSeeder/spotlight-1.png')
    const out = await optimizeImage(input)

    expect(inspectImageMime(out.buffer)).toBe('image/webp')
    expect(out.buffer.length).toBeLessThan(300 * 1024)
    expect(out.width).toBe(1774) // under the 1920px cap, so not resized
  })

  it('caps the width of oversized images', async () => {
    const input = await sharp({
      create: { width: 4000, height: 2000, channels: 3, background: '#336699' },
    })
      .png()
      .toBuffer()
    const out = await optimizeImage(input)

    expect(out).toMatchObject({ width: 1920, height: 960, mimeType: 'image/webp' })
  })

  it('refuses files that are not images, whatever they claim to be', async () => {
    await expect(optimizeImage(Buffer.from('%PDF-1.7 not an image at all'))).rejects.toThrow(
      'Choose a JPEG, PNG, GIF or WebP image.',
    )
  })
})
