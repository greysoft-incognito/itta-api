import { Model } from '@arkstack/database'
import { MorphManyRelation } from 'arkormx/relationship'
import { User } from 'src/app/models/User'
import { trait } from '@arkstack/common/utils'

export const Likeable = trait((Mdl: typeof Model) => class Likeable extends Mdl {
    id!: string
    userId!: string
    likeableType!: string
    likeableId!: string
    createdAt!: Date
    updatedAt!: Date

    /**
     * Get the parent likeable model (user or post).
     */
    public likeable (): MorphManyRelation<this, InstanceType<typeof Mdl>> {
        return this.morphMany(Mdl as never, 'likeable') as never
    }

    public likesCount (): Promise<number> {
        return this.likeable().count()
    }

    public isLikedByUser (userId: string): Promise<boolean> {
        return this.likeable().where({ userId }).exists()
    }

    public async toggleLike (userId: string): Promise<void> {
        const existingLike = await this.likeable().where({ userId }).first()
        if (existingLike) {
            await existingLike.delete()
        } else {
            await this.likeable().create({ userId })
        }
    }

    public user () {
        return this.belongsTo(User, 'userId', 'id')
    }
})