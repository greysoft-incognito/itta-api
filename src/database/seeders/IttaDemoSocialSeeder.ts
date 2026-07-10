import { Design } from 'src/app/models/Design'
import { Fabric } from 'src/app/models/Fabric'
import { Follow } from 'src/app/models/Follow'
import { Like } from 'src/app/models/Like'
import type { Model } from '@arkstack/database'
import { Seeder } from '@arkstack/database'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { faker } from './IttaDemoSeederSupport'

/**
 * Social proof — likes (saved/bookmarked items) and follows — so designs/fabrics
 * show non-zero bookmark counts and tailor/seller profiles show real followers.
 * Both are read live (Likeable/Followable `withCount`), so seeding the join rows
 * is enough; the profile `follower_count` fallback column is synced too.
 */
const LIKE_SHARE = 0.7
const FOLLOW_PROBABILITY = 0.55

export class IttaDemoSocialSeeder extends Seeder {
    public async run (): Promise<void> {
        const userIds = (await User.query().get()).all().map(user => user.id)
        if (userIds.length < 2) return

        await this.seedLikes('Design', (await Design.query().get()).all(), userIds)
        await this.seedLikes('Fabric', (await Fabric.query().get()).all(), userIds)
        await this.seedFollows('TailorProfile', (await TailorProfile.query().get()).all(), userIds)
        await this.seedFollows('SellerProfile', (await SellerProfile.query().get()).all(), userIds)
    }

    /** Most items get a handful of likes; likesCount is a live count over these. */
    private async seedLikes (type: string, items: Model[], userIds: string[]): Promise<void> {
        for (const item of items) {
            if (faker.number.float() > LIKE_SHARE) continue

            const likeableId = String(item.getAttribute('id'))
            const likers = faker.helpers.arrayElements(userIds, faker.number.int({ min: 1, max: Math.min(userIds.length, 9) }))
            for (const userId of likers) {
                await Like.query().updateOrCreate(
                    { userId, likeableType: type, likeableId },
                    { userId, likeableType: type, likeableId },
                )
            }
        }
    }

    /** Each user follows a profile with some probability; sync the fallback column. */
    private async seedFollows (type: string, profiles: Model[], userIds: string[]): Promise<void> {
        for (const profile of profiles) {
            const followableId = String(profile.getAttribute('id'))
            const ownerId = String(profile.getAttribute('userId'))

            for (const followerId of userIds) {
                if (followerId === ownerId) continue
                if (faker.number.float() > FOLLOW_PROBABILITY) continue
                await Follow.query().updateOrCreate(
                    { followerId, followableType: type, followableId },
                    { followerId, followableType: type, followableId },
                )
            }

            const count = await Follow.query().where({ followableType: type, followableId }).count()
            await profile.fill({ followerCount: Number(count) }).save()
        }
    }
}
