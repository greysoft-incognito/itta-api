import { CastMap, Model } from 'arkormx'
import { User } from './User'
import { MediaAttachment } from './MediaAttachment'
import { MediaFactory } from 'src/database/factories/MediaFactory'
import { KnownDisks, Storage } from '@arkstack/filesystem'
import { Logger } from '@arkstack/common'

export class Media extends Model {
    declare id: string
    declare ownerId: string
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
                    Logger.warn(`Unable to delete media object "${model.objectKey}": ${(error as Error).message}`)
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

    async signedUrl() {
        return await Storage.disk(this.disk).getSignedUrl(this.objectKey)
    }
}
