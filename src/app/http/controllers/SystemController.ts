import { BaseController } from '@controllers/BaseController'
import { DB } from '@arkstack/database'
import SystemStatusResource from 'src/app/http/resources/SystemStatusResource'

export default class SystemController extends BaseController {
    async health () {
        return new SystemStatusResource({
                status: 'ok',
                service: 'itta-api',
            })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    async ready () {
        await DB.raw('SELECT 1 AS ready')

        return new SystemStatusResource({
                status: 'ready',
                database: 'connected',
            })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }
}
