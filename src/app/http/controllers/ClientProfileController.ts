import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import PublicClientProfileCollection from '../resources/PublicClientProfileCollection'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import { perPage } from '@arkstack/common'

export default class ClientProfileController extends BaseController {
    async index () {
        const viewerId = this.ctx.req.user?.id

        const query = ClientProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .withCount({ followers: true })
            .when(viewerId, q => q.withExists({ 'followers as following': fq => fq.where({ followerId: viewerId }) }))

        return new PublicClientProfileCollection(await query.paginate(perPage(this.query)))
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    async show () {
        const viewerId = this.ctx.req.user?.id

        const profile = await ClientProfile.query()
            .where({ id: String(this.params.client) })
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .withCount({ followers: true })
            .when(viewerId, q => q.withExists({ 'followers as following': fq => fq.where({ followerId: viewerId }) }))
            .firstOrFail()

        return new PublicClientProfileResource(profile)
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }
}
