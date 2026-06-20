import { BaseController } from '@controllers/BaseController'
import { Dispute } from '@app/models/Dispute'
import DisputeCollection from 'src/app/http/resources/DisputeCollection'
import DisputeResource from 'src/app/http/resources/DisputeResource'
import { perPage } from '@arkstack/common'

/**
 * Admin/DisputeController
 *
 * The operator dispute queue: list disputes (newest first, filter by status).
 * Resolution stays on `POST /disputes/:dispute/resolve` (work routes), gated by
 * the same `disputes.resolve` permission. Read-only here.
 */
export default class AdminDisputeController extends BaseController {
    async index () {
        const query = Dispute.query()
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new DisputeCollection(await query.paginate(perPage(this.query)))
            .additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** A single dispute with its full message thread, for the detail surface. */
    async show () {
        const dispute = await Dispute.query().with(['messages']).findOrFail(String(this.params.dispute))

        return new DisputeResource(dispute).additional({ status: 'success', message: 'OK', code: 200 })
    }
}
