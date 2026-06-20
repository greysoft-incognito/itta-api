import { BaseController } from '@controllers/BaseController'
import { DB } from '@arkstack/database'
import SystemStatusResource from 'src/app/http/resources/SystemStatusResource'
import { renderMetrics } from '@app/support/metrics'

export default class SystemController extends BaseController {
    async health () {
        return new SystemStatusResource({
            status: 'ok',
            service: 'itta-api',
        }).additional({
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
        }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** Prometheus metrics (text exposition format) for the monitoring stack to scrape. */
    metrics () {
        const res = this.ctx.res
        res.status(200).type('text/plain; version=0.0.4; charset=utf-8')

        return res.send(renderMetrics())
    }
}
