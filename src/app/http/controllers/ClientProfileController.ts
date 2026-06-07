import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import PublicClientProfileCollection from '../resources/PublicClientProfileCollection'
import PublicClientProfileResource from 'src/app/http/resources/PublicClientProfileResource'
import { perPage } from '@arkstack/common'

export default class ClientProfileController extends BaseController {
    async index () {
        const query = ClientProfile.query()
            .with('user')
        // .when(this.query.filter === 'top', q => {
        //     return q.orderBy({ rating: 'desc', completedJobs: 'desc' })
        // }, q => {
        //     return q.orderBy({ createdAt: 'asc' })
        // })

        return new PublicClientProfileCollection(await query.paginate(perPage(this.query)))
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    @Bind()
    async show (client: ClientProfile) {
        return new PublicClientProfileResource(client)
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }
}
