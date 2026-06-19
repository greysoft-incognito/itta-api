import AdminAuditLogCollection from 'src/app/http/resources/AdminAuditLogCollection'
import { AdminAuditLog } from '@app/models/AdminAuditLog'
import { BaseController } from '@controllers/BaseController'
import { perPage } from '@arkstack/common'

/**
 * Admin/AuditController
 *
 * Read-only admin-action audit trail. Filter by `?action=` or `?adminId=`.
 * Append-only — entries are written by `recordAdminAction`, never edited here.
 */
export default class AdminAuditController extends BaseController {
    async index () {
        const query = AdminAuditLog.query()
            .when(this.query.action, q => q.where({ action: String(this.query.action) }))
            .when(this.query.adminId, q => q.where({ adminId: String(this.query.adminId) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new AdminAuditLogCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }
}
