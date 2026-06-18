import { Model } from 'arkormx'
import { Media } from './Media'

/**
 * MediaAttachment
 *
 * Polymorphic join between a {@link Media} row and an owning resource. The file's
 * lifecycle is driven through these rows: attaching flips the media to `attached`,
 * detaching (or deleting the owner) removes the row, and a media with no remaining
 * attachments is collectable. `attachableType` is the owner's class name.
 */
export class MediaAttachment extends Model {
    protected static override table = 'media_attachments'

    declare id: string
    declare mediaId: string
    declare attachableType: string
    declare attachableId: string
    declare collection: string
    declare position: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static override columns = {
        mediaId: 'media_id',
        attachableType: 'attachable_type',
        attachableId: 'attachable_id',
    }

    media () {
        return this.belongsTo(Media, 'mediaId', 'id')
    }
}
