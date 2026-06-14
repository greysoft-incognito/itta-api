import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { perPage } from '@arkstack/common'

export default class CreatorProfileController extends BaseController {
    async index () {
        const query = CreatorProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .withCount({
                'jobs as completedJobsCount': q => q.where({ status: 'completed' }),
            })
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

    @Bind()
    async show (creator: CreatorProfile) {
        const profile = await CreatorProfile.query()
            .where({ id: creator.id })
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .with({
                jobs: q => q.where({ status: 'completed' }),
            })
            .firstOrFail()

        return new PublicCreatorProfileResource(profile).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
