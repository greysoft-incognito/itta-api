import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { SupportTicket } from '@app/models/SupportTicket'
import SupportTicketCollection from 'src/app/http/resources/SupportTicketCollection'
import SupportTicketResource from 'src/app/http/resources/SupportTicketResource'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

const KINDS = ['question', 'suggestion', 'problem', 'rating']

/**
 * SupportTicketController
 *
 * User-submitted support items — help questions, suggestions, problem reports,
 * and product ratings. Tickets are owner-scoped: a user only ever sees and
 * submits their own. Admin triage (list-all, status/response) lives in
 * `admin/SupportTicketController`. Backs the frontend `supportApi`.
 */
export default class SupportTicketController extends BaseController {
    /** Submit a support item (the acting user owns it; status starts `open`). */
    async create () {
        const data = await this.validate({
            kind: ['required', `in:${KINDS.join(',')}`],
            subject: ['nullable', 'string', 'max:200'],
            category: ['nullable', 'string', 'max:60'],
            message: ['nullable', 'string', 'max:5000'],
            rating: ['nullable', 'integer', 'min:1', 'max:5'],
        })

        // A rating needs a score; every other kind needs a message.
        if (data.kind === 'rating') {
            if (data.rating == null) throw new RequestException('A rating is required', 422)
        } else if (!data.message || !String(data.message).trim()) {
            throw new RequestException('A message is required', 422)
        }

        const ticket = await new SupportTicket().fill({
            userId: this.userId(),
            kind: data.kind,
            subject: data.subject ?? null,
            category: data.category ?? null,
            message: data.message ?? '',
            rating: data.kind === 'rating' ? Number(data.rating) : null,
            status: 'open',
        }).save()

        return new SupportTicketResource(ticket).additional({
            status: 'success', message: 'Thanks — we\'ve received your message', code: 201,
        }).response().setStatusCode(201)
    }

    /** The authenticated user's own tickets, newest first. */
    async index () {
        const query = SupportTicket.query()
            .where({ userId: this.userId() })
            .when(this.query.kind, q => q.where({ kind: String(this.query.kind) }))
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new SupportTicketCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** One of the authenticated user's tickets. */
    async show () {
        const ticket = await this.resolve()
        assertOwner(ticket.userId, this.userId())

        return new SupportTicketResource(ticket).additional({ status: 'success', message: 'OK', code: 200 })
    }

    private async resolve (): Promise<SupportTicket> {
        return SupportTicket.query().findOrFail(String(this.params.supportTicket))
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}
