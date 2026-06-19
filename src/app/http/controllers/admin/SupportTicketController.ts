import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { SupportTicket } from '@app/models/SupportTicket'
import SupportTicketCollection from 'src/app/http/resources/SupportTicketCollection'
import SupportTicketResource from 'src/app/http/resources/SupportTicketResource'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

const STATUSES = ['open', 'in-progress', 'resolved', 'closed']

/**
 * Admin/SupportTicketController
 *
 * Admin-side triage of support tickets: list every ticket (optionally filtered)
 * and move a ticket's status and/or post a response. Owner-side submission and
 * reads live in `users/SupportTicketController`; these routes are admin-gated in
 * `routes/admin.ts`.
 */
export default class AdminSupportTicketController extends BaseController {
    /** Every ticket, newest first, optionally filtered by status/kind. */
    async index () {
        const query = SupportTicket.query()
            .with('user')
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .when(this.query.kind, q => q.where({ kind: String(this.query.kind) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new SupportTicketCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** Move a ticket's status and/or post a response. */
    async update () {
        const ticket = await SupportTicket.query().findOrFail(String(this.params.supportTicket))
        const data = await this.validate({
            status: ['nullable', `in:${STATUSES.join(',')}`],
            response: ['nullable', 'string', 'max:5000'],
        })
        if (data.status == null && data.response == null) {
            throw new RequestException('Provide a status or a response', 422)
        }

        await ticket.fill({
            ...(data.status != null ? { status: data.status } : {}),
            ...(data.response != null ? { response: data.response } : {}),
        }).save()
        await recordAdminAction(this.ctx, {
            action: 'support.update', targetType: 'SupportTicket', targetId: ticket.id,
            meta: { status: data.status ?? null, responded: data.response != null },
        })

        return new SupportTicketResource(ticket).additional({ status: 'success', message: 'Ticket updated', code: 200 })
    }
}
