import { RequestException } from '@arkstack/common'
import sharp from 'sharp'

/** Raster formats we accept, identified by their leading bytes. */
export type ImageMime = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'

/**
 * The image type a file actually is, read from its magic bytes, or null when it
 * isn't a supported raster image. A renamed or mislabelled file can't pass as an
 * image because only its content counts, not the client's declared type.
 *
 * @param buffer
 * @returns
 */
export function inspectImageMime(buffer: Buffer): ImageMime | null {
  if (buffer.length < 12) return null

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }

  if (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a') {
    return 'image/gif'
  }

  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp'
  }

  return null
}

export interface OptimizeOptions {
  /** Largest output in bytes; quality and width step down until it fits. */
  maxBytes?: number
  /** Widest output in pixels (never enlarged). */
  maxWidth?: number
}

export interface OptimizedImage {
  buffer: Buffer
  mimeType: 'image/webp'
  width: number | null
  height: number | null
}

/**
 * Targets: well under 500 KB with no visible loss. WebP at quality 80 is
 * indistinguishable from the source for photos; we never go below 65, where
 * artefacts start to show, and shrink the dimensions instead. 1920px covers
 * full-width display on desktop and 3x phone screens.
 */
const DEFAULT_MAX_BYTES = 300 * 1024
const DEFAULT_MAX_WIDTH = 1920
const START_QUALITY = 80
const MIN_QUALITY = 65

/** Encoder effort: 4 is several times faster than the maximum 6 for a near-identical size. */
const WEBP_EFFORT = 4

/**
 * A first pass this far over the budget can't fit by stepping quality down, so
 * it goes straight to {@link MIN_QUALITY}.
 */
const FAR_OVER_RATIO = 1.5

/**
 * Convert an image to WebP for storage: honour EXIF rotation and cap the width,
 * then fit `maxBytes` by lowering quality to {@link MIN_QUALITY} and, past that,
 * shrinking the width (keeping quality, so it stays clean). Still images are
 * decoded once and every attempt re-encodes those pixels. Animated GIF/WebP
 * stay animated. Refuses a file that isn't a supported image.
 */
export async function optimizeImage(
  input: Buffer,
  options: OptimizeOptions = {},
): Promise<OptimizedImage> {
  RequestException.abortIf(!inspectImageMime(input), 'Choose a JPEG, PNG, GIF or WebP image.', 422)

  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const metadata = await sharp(input, { animated: true }).metadata()
  const animated = (metadata.pages ?? 1) > 1
  let width = Math.min(metadata.width ?? DEFAULT_MAX_WIDTH, options.maxWidth ?? DEFAULT_MAX_WIDTH)
  const source = animated ? null : await decodeOnce(input, width)

  const render = (quality: number) => {
    const pipeline = source
      ? sharp(source.data, { raw: source.raw }).resize({ width, withoutEnlargement: true })
      : sharp(input, { animated: true }).rotate().resize({ width, withoutEnlargement: true })

    return pipeline
      .webp({ quality, effort: WEBP_EFFORT, smartSubsample: true })
      .toBuffer({ resolveWithObject: true })
  }

  let quality = START_QUALITY
  let output = await render(quality)

  if (output.data.length > maxBytes * FAR_OVER_RATIO) {
    quality = MIN_QUALITY
    output = await render(quality)
  }

  // First trade a little quality, never below the floor...
  while (output.data.length > maxBytes && quality > MIN_QUALITY) {
    quality = Math.max(MIN_QUALITY, quality - 5)
    output = await render(quality)
  }

  // ...then shrink the image itself, keeping the quality.
  for (let attempt = 0; output.data.length > maxBytes && width > 320 && attempt < 8; attempt++) {
    width = Math.max(
      320,
      Math.floor(width * Math.min(0.9, Math.sqrt(maxBytes / output.data.length))),
    )
    output = await render(quality)
  }

  RequestException.abortIf(
    output.data.length > maxBytes,
    'That image is too large to store, even after compressing it.',
    422,
  )

  return {
    buffer: output.data,
    mimeType: 'image/webp',
    width: output.info.width ?? null,
    // Animated images report the total strip height; a single frame's is `pageHeight`.
    height: output.info.pageHeight ?? output.info.height ?? null,
  }
}

/** A still image rotated upright, capped at `width` and decoded to raw pixels. */
async function decodeOnce(input: Buffer, width: number) {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true })

  return {
    data,
    raw: { width: info.width, height: info.height, channels: info.channels },
  }
}

/** The shape of an uploaded file as the HTTP layer hands it over. */
export interface UploadedImageFile {
  originalname: string
  buffer: Buffer
  mimetype: string
  size: number
}

/**
 * An uploaded image, optimized to WebP and ready to save: same file shape with
 * the new bytes, type, size and a `.webp` name. Refuses non-images (by content).
 *
 * @param file
 * @param options
 * @returns
 */
export async function toOptimizedUpload<T extends UploadedImageFile>(
  file: T,
  options: OptimizeOptions = {},
): Promise<T> {
  const optimized = await optimizeImage(file.buffer, options)

  return {
    ...file,
    buffer: optimized.buffer,
    mimetype: optimized.mimeType,
    size: optimized.buffer.length,
    originalname: `${file.originalname.replace(/\.[^.]+$/u, '') || 'image'}.webp`,
  }
}
