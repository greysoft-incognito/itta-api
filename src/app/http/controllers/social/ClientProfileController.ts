import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import PublicClientProfileCollection from '../../resources/PublicClientProfileCollection'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import { perPage } from '@arkstack/common'

export default class ClientProfileController extends BaseController {
    async index () {
        const viewerId = this.ctx.req.user?.id

        const query = ClientProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .scope('withFollowStats', viewerId)

        return new PublicClientProfileCollection(await query.paginate(perPage(this.query)))
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    async show () {
        const viewerId = this.ctx.req.user?.id

        // Clients are addressed by their user id (what content carries as
        // `clientId`, and what the public profile resource exposes as `id`).
        const profile = await ClientProfile.query()
            .where({ userId: String(this.params.client) })
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .scope('withFollowStats', viewerId)
            .firstOrFail()

        return new PublicClientProfileResource(profile)
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }
}
