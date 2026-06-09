import { BaseController } from '@controllers/BaseController'
import EntitlementCollection from 'src/app/http/resources/EntitlementCollection'

export default class EntitlementController extends BaseController {
    async index () {
        const user = this.ctx.req.user!
        const entitlements = await user.entitlements()
            .orderBy({ createdAt: 'desc' })
            .get()

        return new EntitlementCollection({ data: entitlements ?? [] as any }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}
