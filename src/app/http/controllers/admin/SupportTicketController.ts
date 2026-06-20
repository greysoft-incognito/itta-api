import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { SupportTicket } from '@app/models/SupportTicket'
import { SupportTicketMessage } from '@app/models/SupportTicketMessage'
import SupportTicketCollection from 'src/app/http/resources/SupportTicketCollection'
import SupportTicketResource from 'src/app/http/resources/SupportTicketResource'
import { User } from '@app/models/User'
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

    /** A single ticket with the submitting user and the full message thread. */
    async show () {
        const ticket = await SupportTicket.query()
            .with(['user', 'messages'])
            .findOrFail(String(this.params.supportTicket))

        return new SupportTicketResource(ticket).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Post a follow-up message from the support team; bumps an open ticket to in-progress. */
    async postMessage () {
        const ticket = await SupportTicket.query().findOrFail(String(this.params.supportTicket))
        const data = await this.validate({ body: ['required', 'string', 'max:5000'] })

        const admin = await User.query().find(this.ctx.req.user!.id)
        const authorName = admin ? `${admin.firstName} ${admin.lastName}`.trim() : 'Support team'

        await new SupportTicketMessage().fill({
            supportTicketId: ticket.id,
            authorType: 'admin',
            authorId: this.ctx.req.user!.id,
            authorName,
            body: data.body,
        }).save()

        if (ticket.status === 'open') await ticket.fill({ status: 'in-progress' }).save()

        await recordAdminAction(this.ctx, {
            action: 'support.message', targetType: 'SupportTicket', targetId: ticket.id,
        })

        const fresh = await SupportTicket.query().with(['user', 'messages']).findOrFail(ticket.id)

        return new SupportTicketResource(fresh).additional({ status: 'success', message: 'Message sent', code: 201 })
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
