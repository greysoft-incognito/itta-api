import { CastMap, Model } from 'arkormx'
import { User } from './User'
import { MediaAttachment } from './MediaAttachment'
import { MediaFactory } from 'src/database/factories/MediaFactory'
import { KnownDisks, Storage } from '@arkstack/filesystem'
import { Logger } from '@arkstack/common'

export class Media extends Model {
  declare id: string
  /** Null for platform-owned files (e.g. seeded carousel banners). */
  declare ownerId: string | null
  declare disk: keyof KnownDisks
  declare objectKey: string
  declare url: string
  declare mimeType: string
  declare byteSize: number
  declare checksum: string
  declare purpose: string
  declare status: string
  declare variants: Record<string, string> | null
  declare createdAt: Date
  declare updatedAt: Date
  protected static override table = 'media'
  protected static factoryClass = MediaFactory

  protected static override columns = {
    ownerId: 'owner_id',
    objectKey: 'object_key',
    mimeType: 'mime_type',
    byteSize: 'byte_size',
  }

  protected override casts: CastMap = {
    variants: 'json',
  }

  protected static override dispatchesEvents = {
    deleting: class DeleteMedia {
      async handle(model: Media) {
        // The row goes either way: a file that is already gone, or a
        // legacy `objectKey` holding a public URL the disk can't
        // address, must not abort the delete — the media sweep walks
        // rows in a loop and one bad key would stall the whole GC.
        try {
          await Storage.disk(model.disk).delete(model.objectKey)
        } catch (error) {
          Logger.warn(
            `Unable to delete media object "${model.objectKey}": ${(error as Error).message}`,
          )
        }
      }
    },
  }

  owner() {
    return this.belongsTo(User, 'ownerId', 'id')
  }

  attachments() {
    return this.hasMany(MediaAttachment, 'mediaId', 'id')
  }

  /**
   * The URL clients are given for this file. On a remote disk it is our own
   * permanent `/api/media/:id` link, which redirects to a freshly signed bucket URL
   * on every load — so a URL held in client state never expires. Local disks
   * serve the file directly.
   */
  async resolveUrl(): Promise<string> {
    if (Storage.disk(this.disk).getDriverName() === 'local') {
      return this.signedUrl()
    }

    const base = String(config('app.url')).replace(/\/+$/, '')

    return `${base}/api/media/${this.id}`
  }

  /**
   * A URL that loads this file right now — what `/api/media/:id` redirects to.
   * Buckets are private, so on a remote disk the key is signed fresh (falling
   * back to the stored URL if signing fails). On a local disk files are served
   * directly: the stored URL when it's absolute (uploads, demo avatars pointing
   * elsewhere), else one built from the key.
   */
  async signedUrl(): Promise<string> {
    const disk = Storage.disk(this.disk)

    if (disk.getDriverName() === 'local') {
      return /^https?:\/\//.test(this.url ?? '') ? this.url : await disk.getUrl(this.objectKey)
    }

    try {
      return await disk.getSignedUrl(this.objectKey)
    } catch {
      return this.url ?? (await disk.getUrl(this.objectKey))
    }
  }
}
