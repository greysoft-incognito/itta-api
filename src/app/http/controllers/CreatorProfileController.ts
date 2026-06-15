import { BaseController } from '@controllers/BaseController'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { perPage } from '@arkstack/common'

export default class CreatorProfileController extends BaseController {
    async index () {
        const viewerId = this.ctx.req.user?.id

        const query = CreatorProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .withCount({
                'jobs as completedJobsCount': q => q.where({ status: 'completed' }),
                followers: true,
            })
            .when(viewerId, q => q.withExists({ 'followers as following': fq => fq.where({ followerId: viewerId }) }))
            .when(this.query.search, q => q.whereHas('user', uq => uq.whereFullText(['firstName', 'lastName'], String(this.query.search))))
            .when(this.query.filter === 'top', q => {
                return q.orderBy({ rating: 'desc', completedJobsCount: 'desc', id: 'asc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc', id: 'asc' })
            })

        return new PublicCreatorProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    async show () {
        const viewerId = this.ctx.req.user?.id

        const profile = await CreatorProfile.query()
            .where({ id: String(this.params.creator) })
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .withCount({ followers: true })
            .when(viewerId, q => q.withExists({ 'followers as following': fq => fq.where({ followerId: viewerId }) }))
            .firstOrFail()

        return new PublicCreatorProfileResource(profile).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
