import { BaseController } from '@controllers/BaseController'
import { sweepOrders } from 'src/app/support/order-sweep'

/**
 * MaintenanceController
 *
 * Admin-triggered maintenance. The order sweep is idempotent and meant to be
 * called on a schedule (e.g. an external cron POSTing to this endpoint) to keep
 * creator reliability fresh and surface overdue orders.
 */
export default class MaintenanceController extends BaseController {
    async sweepOrders () {
        const summary = await sweepOrders()

        return {
            status: 'success',
            message: 'Order sweep complete',
            code: 200,
            data: summary,
        }
    }
}
