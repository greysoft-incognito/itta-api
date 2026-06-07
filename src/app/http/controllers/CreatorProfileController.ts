import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import PublicCreatorProfileResource from 'src/app/http/resources/PublicCreatorProfileResource'
import { User } from 'src/app/models/User'
import { perPage } from '@arkstack/common'

export default class CreatorProfileController extends BaseController {
    async index () {
        const query = CreatorProfile.query()
            .with('user')
            .when(this.query.filter === 'top', q => {
                return q.orderBy({ rating: 'desc', completedJobs: 'desc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc' })
            })

        return new PublicCreatorProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    @Bind()
    async show (creator: CreatorProfile) {
        const user = await User.query().findOrFail(creator.userId)

        return new PublicCreatorProfileResource({
            ...creator.toObject(),
            name: user.name,
        }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
