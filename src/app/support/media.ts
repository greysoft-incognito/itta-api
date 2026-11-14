import { Media } from '@app/models/Media'
import { MediaAttachment } from '@app/models/MediaAttachment'

/** Uploads not attached to anything within this window are swept. */
const PENDING_TTL_MS = 24 * 60 * 60 * 1000
const SWEEP_BATCH_SIZE = 200

/**
 * The storage key for a file `Storage.saveFile()` just wrote.
 *
 * `saveFile` returns `[url, key]`, but on every non-local driver (s3, gcs, ftp)
 * the "key" is the public URL, not a key the disk can address — passing it back
 * to `delete`/`getSignedUrl` throws ("has unallowed characters"). Rebuild the
 * real key from the directory we uploaded into plus the generated file name, so
 * media rows carry a key that works on any disk.
 */
export function storageKeyFor(directory: string, savedKey: string): string {
  const name = savedKey.split('?')[0].split('/').filter(Boolean).pop() ?? savedKey

  return `${directory.replace(/^\/+|\/+$/g, '')}/${name}`
}

/**
 * A profile's avatar URL (signed on private disks), from its loaded
 * `avatarMedia` relation; null when it has none.
 */
export async function avatarUrlOf(profile: unknown): Promise<string | null> {
  const holder = profile as
    { getAttribute?: (key: string) => unknown; avatarMedia?: unknown } | null | undefined
  const media = (holder?.getAttribute?.('avatarMedia') ?? holder?.avatarMedia) as
    { resolveUrl?: () => Promise<string>; url?: string } | null | undefined

  if (!media) return null

  if (typeof media.resolveUrl === 'function') return media.resolveUrl()

  return media.url ?? null
}

/** Ordered media attached to a resource within a collection. */
export async function loadAttachedMedia(
  attachableType: string,
  attachableId: string,
  collection: string,
): Promise<Media[]> {
  const rows = (
    await MediaAttachment.query()
      .where({ attachableType, attachableId, collection })
      .with('media')
      .orderBy({ position: 'asc' })
      .get()
  ).all()

  return rows
    .map((row) => row.getAttribute('media') as Media | null)
    .filter((media): media is Media => Boolean(media))
}

/** Resolved URLs for a resource's attached media — for serialization. */
export async function attachedMediaUrls(
  attachableType: string,
  attachableId: string,
  collection: string,
): Promise<string[]> {
  const media = await loadAttachedMedia(attachableType, attachableId, collection)

  return Promise.all(media.map((item) => item.resolveUrl()))
}

type Attachable = {
  getAttribute(key: string): unknown
  setAttribute(key: string, value: unknown): void
}

/** Resolved attached-media URLs for many resources at once (one query). */
export async function attachedMediaUrlsForMany(
  attachableType: string,
  attachableIds: string[],
  collection: string,
): Promise<Map<string, string[]>> {
  const grouped = new Map<string, string[]>()

  if (!attachableIds.length) return grouped

  const rows = (
    await MediaAttachment.query()
      .where({ attachableType, collection })
      .whereIn('attachableId', attachableIds)
      .with('media')
      .orderBy({ position: 'asc' })
      .get()
  ).all()

  for (const row of rows) {
    const media = row.getAttribute('media') as Media | null

    if (!media) continue
    const key = String(row.getAttribute('attachableId'))
    const list = grouped.get(key) ?? []

    list.push(await media.resolveUrl())
    grouped.set(key, list)
  }

  return grouped
}

/**
 * Set `attr` on each model to its attached-media URLs (batched). Resources read
 * that attribute, falling back to any legacy URL column for seeded data.
 */
export async function hydrateMedia(
  models: Attachable[],
  attachableType: string,
  collection: string,
  attr: string,
): Promise<void> {
  const ids = models.map((model) => String(model.getAttribute('id')))
  const grouped = await attachedMediaUrlsForMany(attachableType, ids, collection)

  for (const model of models) {
    model.setAttribute(attr, grouped.get(String(model.getAttribute('id'))) ?? [])
  }
}

export interface MediaRef {
  id: string
  url: string
}

/** Attached media as `{ id, url }` refs for many resources at once (one query). */
export async function attachedMediaRefsForMany(
  attachableType: string,
  attachableIds: string[],
  collection: string,
): Promise<Map<string, MediaRef[]>> {
  const grouped = new Map<string, MediaRef[]>()

  if (!attachableIds.length) return grouped

  const rows = (
    await MediaAttachment.query()
      .where({ attachableType, collection })
      .whereIn('attachableId', attachableIds)
      .with('media')
      .orderBy({ position: 'asc' })
      .get()
  ).all()

  for (const row of rows) {
    const media = row.getAttribute('media') as Media | null

    if (!media) continue
    const key = String(row.getAttribute('attachableId'))
    const list = grouped.get(key) ?? []

    list.push({ id: String(media.id), url: await media.resolveUrl() })
    grouped.set(key, list)
  }

  return grouped
}

/** Like {@link hydrateMedia} but sets `{ id, url }` refs — for edit screens. */
export async function hydrateMediaRefs(
  models: Attachable[],
  attachableType: string,
  collection: string,
  attr: string,
): Promise<void> {
  const ids = models.map((model) => String(model.getAttribute('id')))
  const grouped = await attachedMediaRefsForMany(attachableType, ids, collection)

  for (const model of models) {
    model.setAttribute(attr, grouped.get(String(model.getAttribute('id'))) ?? [])
  }
}

interface SyncMediaOptions {
  attachableType: string
  attachableId: string
  collection: string
  mediaIds: string[]
  ownerId: string
}

/**
 * Reconcile a resource's attached media to exactly `mediaIds`, in order. Only the
 * owner's media may be attached; unknown/foreign ids are ignored. Media detached
 * here that lose their last attachment are deleted (file removed via the Media
 * `deleting` event).
 */
export async function syncMedia(opts: SyncMediaOptions): Promise<void> {
  const { attachableType, attachableId, collection, mediaIds, ownerId } = opts

  const owned = mediaIds.length
    ? (await Media.query().whereIn('id', mediaIds).where({ ownerId }).get()).all()
    : []
  const ownedIds = new Set(owned.map((media) => String(media.id)))
  const orderedIds = mediaIds.map(String).filter((id) => ownedIds.has(id))

  const detached: string[] = []

  await MediaAttachment.transaction(async () => {
    const existing = (
      await MediaAttachment.query().where({ attachableType, attachableId, collection }).get()
    ).all()
    const keep = new Set(orderedIds)
    const existingByMedia = new Map<string, MediaAttachment>()

    for (const row of existing) {
      const mediaId = String(row.getAttribute('mediaId'))

      if (keep.has(mediaId)) {
        existingByMedia.set(mediaId, row)
      } else {
        detached.push(mediaId)
        await row.delete()
      }
    }

    for (let position = 0; position < orderedIds.length; position++) {
      const mediaId = orderedIds[position]
      const row = existingByMedia.get(mediaId)

      if (row) {
        await row.fill({ position }).save()
      } else {
        await new MediaAttachment()
          .fill({ mediaId, attachableType, attachableId, collection, position })
          .save()
      }
    }

    for (const media of owned) {
      if (media.getAttribute('status') !== 'attached') {
        await media.fill({ status: 'attached' }).save()
      }
    }
  })

  await collectOrphans(detached)
}

/** Delete media (and its file) that no longer has any attachment. */
async function collectOrphans(mediaIds: string[]): Promise<void> {
  for (const mediaId of mediaIds) {
    const remaining = Number(await MediaAttachment.query().where({ mediaId }).count())

    if (remaining > 0) continue

    const media = await Media.query().where({ id: mediaId }).first()

    if (media) await media.delete()
  }
}

/** GC unattached uploads older than the TTL, in bounded batches. Mirrors the order sweep. */
export async function sweepMedia(now: number = Date.now()): Promise<{ sweptPending: number }> {
  let sweptPending = 0

  await Media.query()
    .where({ status: 'pending' })
    .whereRaw('"createdAt" < ?', [new Date(now - PENDING_TTL_MS)])
    .chunkById(SWEEP_BATCH_SIZE, async (batch) => {
      for (const media of batch.all()) await media.delete()

      sweptPending += batch.all().length
    })

  return { sweptPending }
}
