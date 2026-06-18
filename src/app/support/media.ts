import { Media } from '@app/models/Media'
import { MediaAttachment } from '@app/models/MediaAttachment'
import { Storage } from '@arkstack/filesystem'

/** Uploads not attached to anything within this window are swept. */
const PENDING_TTL_MS = 24 * 60 * 60 * 1000

/** Build a media's public URL fresh from its disk + objectKey (host-agnostic). */
export async function resolveMediaUrl (media: Media): Promise<string> {
    return Storage.disk(media.disk).getUrl(media.objectKey)
}

/** Ordered media attached to a resource within a collection. */
export async function loadAttachedMedia (
    attachableType: string, attachableId: string, collection: string,
): Promise<Media[]> {
    const rows = (await MediaAttachment.query()
        .where({ attachableType, attachableId, collection })
        .with('media')
        .orderBy({ position: 'asc' })
        .get()).all()

    return rows
        .map(row => row.getAttribute('media') as Media | null)
        .filter((media): media is Media => Boolean(media))
}

/** Resolved URLs for a resource's attached media — for serialization. */
export async function attachedMediaUrls (
    attachableType: string, attachableId: string, collection: string,
): Promise<string[]> {
    const media = await loadAttachedMedia(attachableType, attachableId, collection)

    return Promise.all(media.map(resolveMediaUrl))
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
export async function syncMedia (opts: SyncMediaOptions): Promise<void> {
    const { attachableType, attachableId, collection, mediaIds, ownerId } = opts

    const owned = mediaIds.length
        ? (await Media.query().whereIn('id', mediaIds).where({ ownerId }).get()).all()
        : []
    const ownedIds = new Set(owned.map(media => String(media.id)))
    const orderedIds = mediaIds.map(String).filter(id => ownedIds.has(id))

    const detached: string[] = []

    await MediaAttachment.transaction(async () => {
        const existing = (await MediaAttachment.query()
            .where({ attachableType, attachableId, collection }).get()).all()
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
                    .fill({ mediaId, attachableType, attachableId, collection, position }).save()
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
async function collectOrphans (mediaIds: string[]): Promise<void> {
    for (const mediaId of mediaIds) {
        const remaining = Number(await MediaAttachment.query().where({ mediaId }).count())
        if (remaining > 0) continue

        const media = await Media.query().where({ id: mediaId }).first()
        if (media) await media.delete()
    }
}

/** GC unattached uploads older than the TTL. Mirrors the order sweep. */
export async function sweepMedia (now: number = Date.now()): Promise<{ sweptPending: number }> {
    const stale = (await Media.query()
        .where({ status: 'pending' })
        .whereRaw('"createdAt" < ?', [new Date(now - PENDING_TTL_MS)])
        .get()).all()

    for (const media of stale) await media.delete()

    return { sweptPending: stale.length }
}
