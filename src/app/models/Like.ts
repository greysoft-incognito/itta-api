import { Model } from '@arkstack/database'

export class Like extends Model {
    protected static override table = 'likes'

    declare id: string
    declare userId: string
    declare likeableType: string
    declare likeableId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static override columns = {
        userId: 'user_id',
        likeableType: 'likeable_type',
        likeableId: 'likeable_id',
    }
}
